# Functions the AI can call to read real data from the database.
# Every tool runs for ONE signed-in user: anything personal (deals, payments, disputes, requests) is filtered by
# that user here, never by ids Gemini sends, so a prompt can't make the assistant read someone else's data.
# Results are plain dicts of strings/numbers because agent.py feeds them back to Gemini with json.dumps.

from decimal import Decimal

from django.db.models import Count, Sum

from ...models import Deals, Dispute, Escrow, Offers, Payment, Profiles, Requests

ALL_ROLES = {"creator", "brand", "admin"}


class AssistantTools:
    MAX_LIMIT = 6  # lists show the top 6; the rest are flagged as "more available"

    # where the full list lives in the app, per tool and role (names match the sidebar)
    FULL_LIST_PAGE = {
        "search_creators": {"brand": "Browse Creators"},
        "search_brands": {"creator": "Browse Brands"},
        "browse_offers": {"creator": "Offers", "brand": "Offers"},
        "my_deals": {"creator": "Deals", "brand": "Deals", "admin": "Deals & Escrows"},
        "my_disputes": {"creator": "Payments", "brand": "Payments", "admin": "Disputes"},
    }

    # name -> who may call it and how Gemini should call it (this text goes into the prompt)
    SPECS = {
        "search_creators": {
            "roles": ALL_ROLES,
            "usage": 'find creators. params: {"niche": "fitness", "keyword": "part of a username", "limit": 6}',
        },
        "search_brands": {
            "roles": ALL_ROLES,
            "usage": 'find brands. params: {"niche": "tech", "keyword": "part of a brand name", "limit": 6}',
        },
        "browse_offers": {
            "roles": ALL_ROLES,
            "usage": ('active creator micro-offers brands can book. '
                      'params: {"keyword": "words in the title", "content_type": "video|photography|tutorial|social|other", '
                      '"max_price": 5000, "limit": 6}'),
        },
        "open_requests": {
            "roles": ALL_ROLES,
            "usage": ('brand requests. For creators/admins: open requests they can send proposals to. '
                      'For a brand: their own requests with proposal counts. '
                      'params: {"keyword": "words in the title", "platform": "tiktok|instagram|youtube", "limit": 6}'),
        },
        "my_deals": {
            "roles": ALL_ROLES,
            "usage": ('the user\'s deals (all deals for an admin) with price, deadline, deal status and escrow status. '
                      'params: {"status": "active|completed|disputed|cancelled", "limit": 6}'),
        },
        "payment_summary": {
            "roles": ALL_ROLES,
            "usage": ('money totals: for a brand what they funded / is held / was released; for a creator what is '
                      'held for them / paid out / pending; for an admin platform totals and fees. params: {}'),
        },
        "my_disputes": {
            "roles": ALL_ROLES,
            "usage": ('disputes on the user\'s deals (every dispute for an admin). '
                      'params: {"status": "open|resolved_release|resolved_refund", "limit": 6}'),
        },
    }

    def __init__(self, user):
        self.user = user
        self.role = getattr(user, "role", None)

    # ---- plumbing ----

    def available(self) -> list[str]:
        return [name for name, spec in self.SPECS.items() if self.role in spec["roles"]]

    def describe(self) -> str:
        """ tool list for the prompt, only what this role may call """
        return "\n".join(f"- {name}: {self.SPECS[name]['usage']}" for name in self.available())

    def run(self, name, params) -> dict:
        if name not in self.available():
            # Gemini sometimes invents a tool (e.g. "list_users"); tell it so it can answer honestly
            return {"error": f"There is no tool called {name!r} for this user. Available tools: "
                             f"{', '.join(self.available()) or 'none'}. Tell the user you can't look that up."}
        if self.user is None:
            return {"error": "No signed-in user."}
        try:
            return getattr(self, f"_{name}")(params if isinstance(params, dict) else {})
        except Exception as e:  # a bad param or DB error becomes a message Gemini can relay, not a 500
            return {"error": f"{name} failed: {e}"}

    def _limit(self, params) -> int:
        try:
            return max(1, min(int(params.get("limit", self.MAX_LIMIT)), self.MAX_LIMIT))
        except (TypeError, ValueError):
            return self.MAX_LIMIT

    def _top(self, tool, key, queryset, params, to_dict) -> dict:
        """
        the first `limit` rows (max 6) plus, when there are more, a note telling Gemini to say so.
        Fetches limit + 1 rows to know if more exist; only counts the total when they do.
        """
        limit = self._limit(params)
        rows = list(queryset[: limit + 1])
        result = {key: [to_dict(row) for row in rows[:limit]]}
        if len(rows) > limit:
            page = self.FULL_LIST_PAGE.get(tool, {}).get(self.role)
            where = f"the full list is on the {page} page" if page else "they can narrow it with a keyword, niche or status"
            result["more_available"] = (f"Showing the top {limit} of {queryset.count()}. "
                                        f"After the list, tell the user more are available and that {where}.")
        return result

    @staticmethod
    def _money(value) -> str:
        return f"KES {Decimal(value or 0):,.2f}"

    @staticmethod
    def _profile_card(profile) -> dict:
        """ public profile fields only: no email or phone """
        return {
            "username": profile.usersdata.username,
            "bio": profile.bio or "",
            "specialities": [ps.speciality.speciality_name for ps in profile.specialities.all()],
            "tiktok_url": profile.tiktok_url or "",
            "instagram_url": profile.instagram_url or "",
            "youtube_url": profile.youtube_url or "",
        }

    def _search_profiles(self, tool, key, role, params) -> dict:
        # select_related joins the user row; prefetch_related loads the specialities in one extra query
        queryset = (Profiles.objects.select_related("usersdata")
                    .prefetch_related("specialities__speciality")
                    .filter(usersdata__role=role))
        if params.get("niche"):
            queryset = queryset.filter(specialities__speciality__speciality_name__icontains=params["niche"])
        if params.get("keyword"):
            queryset = queryset.filter(usersdata__username__icontains=params["keyword"])
        return self._top(tool, key, queryset.distinct().order_by("-created_at"), params, self._profile_card)

    def _my_deals_queryset(self):
        deals = Deals.objects.all()
        if self.role == "brand":
            deals = deals.filter(brand=self.user)
        elif self.role == "creator":
            deals = deals.filter(creator__usersdata=self.user)
        return deals  # admin: every deal

    # ---- tools ----

    def _search_creators(self, params) -> dict:
        return self._search_profiles("search_creators", "creators", "creator", params)

    def _search_brands(self, params) -> dict:
        return self._search_profiles("search_brands", "brands", "brand", params)

    def _browse_offers(self, params) -> dict:
        offers = Offers.objects.select_related("creator__usersdata").filter(status="active")
        if params.get("keyword"):
            offers = offers.filter(title__icontains=params["keyword"])
        if params.get("content_type"):
            offers = offers.filter(content_type=params["content_type"])
        if params.get("max_price") not in (None, ""):
            offers = offers.filter(amount__lte=Decimal(str(params["max_price"])))
        return self._top("browse_offers", "offers", offers.order_by("-created_at"), params, lambda o: {
            "title": o.title,
            "creator": o.creator.usersdata.username,
            "price": self._money(o.amount),
            "delivery_days": o.delivery_days,
            "content_type": o.content_type or "",
        })

    def _open_requests(self, params) -> dict:
        requests = Requests.objects.select_related("brand").annotate(proposal_count=Count("proposals"))
        if self.role == "brand":
            requests = requests.filter(brand=self.user)  # a brand sees its own requests, any status
        else:
            requests = requests.filter(status="open")
        if params.get("keyword"):
            requests = requests.filter(title__icontains=params["keyword"])
        if params.get("platform"):
            requests = requests.filter(platform=params["platform"])
        return self._top("open_requests", "requests", requests.order_by("-created_at"), params, lambda r: {
            "title": r.title,
            "brand": r.brand.username,
            "budget": self._money(r.amount) if r.amount is not None else "not set",
            "platform": r.platform or "",
            "status": r.status,
            "proposals": r.proposal_count,
        })

    def _my_deals(self, params) -> dict:
        deals = (self._my_deals_queryset()
                 .select_related("request", "brand", "creator__usersdata", "escrow")
                 .annotate(work_count=Count("deliverables")))
        if params.get("status"):
            deals = deals.filter(status=params["status"])

        def to_dict(d):
            escrow = getattr(d, "escrow", None)
            return {
                "title": d.request.title,
                "brand": d.brand.username,
                "creator": d.creator.usersdata.username,
                "price": self._money(d.agreed_price),
                "deadline": d.deadline.date().isoformat() if d.deadline else "none",
                "deal_status": d.status,
                "escrow_status": escrow.status if escrow else "not funded yet",
                "work_items_submitted": d.work_count,
            }
        return self._top("my_deals", "deals", deals.order_by("-created_at"), params, to_dict)

    def _payment_summary(self, params) -> dict:
        escrows = Escrow.objects.filter(deal__in=self._my_deals_queryset())

        def total(qs, field):
            return self._money(qs.aggregate(s=Sum(field))["s"])

        if self.role == "brand":
            return {
                "total_funded": total(escrows.exclude(status="pending"), "amount"),
                "held_in_escrow": total(escrows.filter(status="funded"), "amount"),
                "released_to_creators": total(escrows.filter(status="released"), "amount"),
                "refunded_to_you": total(escrows.filter(status="refunded"), "amount"),
            }
        payouts = Payment.objects.filter(escrow__in=escrows, kind="payout")
        if self.role == "creator":
            return {
                "held_for_you": total(escrows.filter(status="funded"), "creator_amount"),
                "paid_out": total(payouts.filter(status="completed"), "amount"),
                "payout_in_progress": total(payouts.filter(status="processing"), "amount"),
            }
        return {  # admin: whole platform
            "held_in_escrow": total(escrows.filter(status="funded"), "amount"),
            "paid_to_creators": total(payouts.filter(status="completed"), "amount"),
            "refunded_to_brands": total(escrows.filter(status="refunded"), "amount"),
            "fees_earned": total(escrows.filter(status="released"), "fee"),
            "open_disputes": Dispute.objects.filter(status="open").count(),
        }

    def _my_disputes(self, params) -> dict:
        disputes = (Dispute.objects.filter(deal__in=self._my_deals_queryset())
                    .select_related("deal__request", "opened_by"))
        if params.get("status"):
            disputes = disputes.filter(status=params["status"])
        return self._top("my_disputes", "disputes", disputes.order_by("-created_at"), params, lambda d: {
            "deal": d.deal.request.title,
            "opened_by": d.opened_by.username,
            "reason": d.reason[:300],
            "status": d.status,
            "opened_on": d.created_at.date().isoformat(),
            "admin_note": d.admin_note or "",
        })
