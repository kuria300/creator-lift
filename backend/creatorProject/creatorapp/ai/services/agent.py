# This is the brain. 
# It receives the user's message from the view, calls llm.py to get a response, pulls the right prompt from prompts.py, and later will plug in memory and tools. 
# The view only talks to this file everything else is hidden behind it.

# It tells other developers, "This is an internal implementation detail. Do not call this method from outside the class."
# _build_tool the underscore

import json
from .llm import GeminiLLM
from django.conf import settings
from django.core.cache import caches
from .prompts import get_system_prompt, get_support_prompt, get_onboarding_prompt, get_guest_prompt, get_role_context
from .tools import AssistantTools
from ...models import AIConversation, AIMessage
from django.apps import apps
from django.contrib.auth import get_user_model

memory_cache=caches['default']

HISTORY_TIMEOUT= 60 * 60
HISTORY_LIMIT=10

class AIagent:
    def __init__(self, llm=None):

        self.llm = llm or apps.get_app_config('creatorapp').gemini_llm

    def handle_message(self, message, sender_id, conversation_id=None):
        """
         fetch converation history from redis
         fetch system prompts from prompt.py
         get the message build a full payload and send to llm
         if user requuires tool -yes
         call tools.py and send back to gemini to get full ans
         send updated history to redis
         send to view+serializers
        """
        try:
            is_new_conversation = not conversation_id
            if not conversation_id:
                conversation = AIConversation.objects.create(user_id=sender_id)
                conversation_id=str(conversation.id)
            else:
                try:
                    conversation = AIConversation.objects.get(id=conversation_id, user_id=sender_id)
                except AIConversation.DoesNotExist:
                    #  stops executing the current block and begins unwinding the call stack to find an enclosing try...except block capable of handling that specific error type. 
                    raise Exception("Conversation not found")


            history = self._get_history(conversation_id, conversation)

            user = self._get_user(sender_id)
            # onboarding is for the user's first-ever assistant chat; "New chat" later must not re-onboard them
            is_first_chat = is_new_conversation and not AIConversation.objects.filter(
                user_id=sender_id).exclude(id=conversation.id).exists()
            system_prompt = self._select_prompt(message, user, is_first_chat)
            # tailor every prompt (onboarding, support, main) to the signed-in role: creator, brand or admin
            role_context = get_role_context(getattr(user, 'role', None), getattr(user, 'username', None))
            if role_context:
                system_prompt = f"{system_prompt}\n\n{role_context}"
            # tools run as this user, so they only ever see this user's deals, payments and disputes
            tools = AssistantTools(user)
            full_prompt = self._build_prompt(system_prompt, history, message, tools)

            llm_response = self.llm.generate(full_prompt)

            final_reply = self._handle_tool_call(llm_response, full_prompt, tools)

            AIMessage.objects.create(conversation=conversation, role="user", content=message)
            AIMessage.objects.create(conversation=conversation, role="model", content=final_reply)

            history.append({"role": "user",  "content": message})
            history.append({"role": "model", "content": final_reply})
            self._save_history(conversation_id, history[-HISTORY_LIMIT:])
 
            return {"success": True, "reply": final_reply, "conversation_id":conversation_id}

        except Exception as e:
            return {'success':False, "error":str(e)}

    def handle_guest_message(self, message, history):
        """
        one reply for a visitor who isn't signed in: guest prompt, no tools, nothing saved to the database
        (the caller keeps the short history in the cache). Raises if the LLM call fails.
        """
        parts = [f"[System]\n{get_guest_prompt()}\n\nReply in plain text."]
        if history:
            conversation = "\n".join(f"{turn['role']}: {turn['content']}" for turn in history)
            parts.append(f"[Conversation so far]\n{conversation}")
        parts.append(f"[New message]\n user: {message}")
        return self.llm.generate("\n\n".join(parts), max_tokens=settings.GUEST_CHAT_MAX_TOKENS)

    def _select_prompt(self, message, user, is_first_chat):
        """
        help select the most appropirate promt to use
        """
        if is_first_chat:
            return get_onboarding_prompt()
        
        support_keys =("help", "support", "issue", "problem", "broken", "not working","error", "billing", "refund", "account", "cancel", "charge")
        if any(kw in message.lower() for kw in support_keys):
            return get_support_prompt(getattr(user, 'email', None))

        return get_system_prompt()

    def _get_user(self, sender_id):
        """the signed-in user (for role, username and email), or None if it no longer exists"""
        User = get_user_model()
        try:
            return User.objects.only('role', 'username', 'email').get(id=sender_id)
        except User.DoesNotExist:
            return None



    def _handle_tool_call(self, llm_response, original_text, tools):
        """
        check if llm_response is plaintext if it is retrurn response as it is

        if llm_response is JSON we call the tool passed and get final_reply then return results back toi gemini
        
        """

        try:
            # Gemini often wraps the JSON in ```json fences; strip them or the raw JSON is shown to the user
            text = (llm_response or "").strip()
            if text.startswith("```"):
                text = text.strip("`").removeprefix("json").strip()
            parsed = json.loads(text)

            if not isinstance(parsed, dict) or not parsed.get('tool_call'):
                return llm_response
            
            tool_name = parsed.get("tool")
            params= parsed.get("params", {})

            tool_result = tools.run(tool_name, params)
 
            # Feed result back to Gemini for a final human-readable reply
            followup_prompt = (
                f"{original_text}\n\n"
                f"[Tool result from {tool_name}]\n"
                f"{json.dumps(tool_result)}\n\n"
                f"Now give a helpful reply to the user based on this data. "
                f"If it has a \"more_available\" note, list what was returned and then follow that note."
            )
 
            final_reply = self.llm.generate(followup_prompt)
            return final_reply
 
        except (json.JSONDecodeError, KeyError):
            # Not JSON plain text reply, no tool needed
            return llm_response

    def _get_history(self, conversation_id, conversation=None):
        """ get conversation history from cache"""

        key = f'history:{conversation_id}'
        history=memory_cache.get(key=key)

        # cache hit
        if history is not None:
            return history
        
        if conversation is None:
            try:
                conversation = AIConversation.objects.get(id=conversation_id)
            except AIConversation.DoesNotExist:
                return []


        # cache miss so we fetch from db and populate cache
        messages= AIMessage.objects.filter(conversation=conversation).order_by('created_at')
        # return last 10 25-10 = messages[15:]
        messages=messages[max(0, (len(messages)-HISTORY_LIMIT)):]

        history = [{"role": msg.role, "content": msg.content} for msg in messages]

        if history:
            self._save_history(conversation_id, history)

        return history 
        
    def _save_history(self, conversation_id, history):
        """ save history to redis cache"""

        key =f'history:{conversation_id}'
        history = memory_cache.set(key, history, timeout=HISTORY_TIMEOUT)

    def _build_prompt(self, system_prompt, history, message, tools):
        """
        assemble the full text and send to Gemini

        parts=[
          [system]
          you are a helpful assiatant..

          you have access to these tools: search, weather
          to call a tool only respond in JSON:
          {tool_call: true, "tool":"tool_name", params: {}}
          other wise reply normally as plain text
        ]

        [Conversation so far]
        user: Hello
        model: Hi there!

        [New message]
        user: What is the weather?


        """

        # the \n creates a new line \n\n creates a blank line
        
        parts = [
            f"[System]\n{system_prompt}\n\n"
            f"You can read real platform data with these tools (they only return what this user may see):\n"
            f"{tools.describe()}\n"
            f"Use a tool whenever the user asks about their own deals, payments, disputes, requests, "
            f"or wants to find creators, brands or offers. Never invent that data.\n"
            f"To call a tool respond ONLY with JSON:\n"
            f'{{"tool_call": true, "tool": "tool_name", "params": {{}}}}\n'
            f"Otherwise reply normally as plain text.\n"
            f"The chat window has already greeted the user, so never open with a greeting, "
            f"your own name or theirs; start with the answer."
        ]

        if history:
            conversation = "\n".join( f"{turn['role']}: {turn['content']}" for turn in history)
            parts.append(f"[Conversation so far]\n{conversation}")
 
        parts.append(f"[New message]\n user: {message}")

        #  puts each on mew block
        return "\n\n".join(parts)

