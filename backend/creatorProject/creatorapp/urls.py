from django.urls import path
from .views import auth_views, user_views, createor_views, api_view, avatar_views, brand_views, api_conv, api_messages

urlpatterns=[
    path('', auth_views.homePage.as_view(), name='home'),
    path('api/google/login',auth_views.GoogleLoginView.as_view(), name='google_callback'),
    path('api/register', auth_views.RegisterPage.as_view(), name='registration'),
    path('api/login', auth_views.normal_loginPage.as_view(), name='normal_login'),
    path('api/logout', auth_views.LogoutPage.as_view(), name='logout'),
    path('api/password/forgot', auth_views.ForgotPasswordView.as_view(), name='forgotpassword'),
    path('api/password/reset', auth_views.ResetPasswordView.as_view(), name='resetpassword'),
    path('profile', user_views.ProfilePage.as_view(), name='profile'),
    path('api/me', user_views.MeView.as_view(), name='storesession'),
    path('api/dashboard/creator', createor_views.creatorDashView.as_view(), name='creatordashboard'),
    path('api/deal/creator', createor_views.CreatorDealView.as_view(), name='dealviews'),
    path('api/chat', api_view.ChatView.as_view(), name='chatbot'),
    path('api/chat/history/', api_view.ChatHistoryView.as_view(), name='chathistory'),
    path('api/offers/creator', createor_views.CreatorOfferView.as_view(), name='offerviews'),
    # all offers
    path('api/offers', createor_views.Alloffers.as_view(), name='Allofferviews'),
    path('api/profile', createor_views.ProfileCreator.as_view(), name='creatorprofie'),
    path('api/specialities', createor_views.ProfileSpeciality.as_view(), name='fetchallsp'),
    path('api/profile/update', createor_views.ProfileUpdateView.as_view(), name='updateprofile'),
    path('api/profile/avatar-presign', avatar_views.ProfileAvatarPreSign.as_view(), name='presigned'),
    path('api/profile/avatar', avatar_views.AvatarSaveView.as_view(), name='saveavatar'),
    path('api/profile/password', createor_views.ProfileUpdatePassword.as_view(), name='passupdate'),
    path('api/brands', createor_views.BrandsList.as_view(), name='brandslist'),
    path('api/brands/<uuid:id>', brand_views.BrandDetailView.as_view(), name='branddetail'),
    #brands
    path('api/dashboard/brand', brand_views.BrandDashView.as_view(), name='branddashboard'),
    path('api/deal/brand', brand_views.BrandDealView.as_view(), name='branddealviews'),
    path('api/offer/brand', brand_views.OffersBrandView.as_view(), name='brandoffers'),
    path('api/request/brand', brand_views.BrandRequestView.as_view(), name='brandrequestcreate'),
    path('api/creators', brand_views.CreatorBrandView.as_view(), name='creators'),
    path('api/offers/image-presign', avatar_views.OfferPresign.as_view(), name='offerimages'),
    path('api/offers/image', avatar_views.OfferSaveView.as_view(), name='offersaveimage'),
    #messages
    path("api/conversations/", api_conv.StartConversationView.as_view()),                  
    path("api/conversations/from-proposal/", api_conv.StartConvoFromProposalView.as_view()),
    path("api/conversations/from-deal/", api_conv.StartConvoFromDealView.as_view()),
    path("api/proposals/", api_conv.CreateProposalView.as_view(), name="proposal-create"),
    path("api/proposals/<uuid:proposal_id>/accept/", api_conv.AcceptProposalView.as_view(), name="proposal-detail"),
    path("api/conversations/<uuid:conversation_id>/messages/", api_messages.ConversationMessagesView.as_view(), name="conversation-messages"),
    path("api/conversations/mine/", api_messages.MyConversationsView.as_view(), name="my-conversations"),
    path('api/notifications/unread-count/', api_messages.UnreadNotificationsCountView.as_view(), name='unread-notification-count'),
    path('api/conversations/attachment-presign', avatar_views.messagesPresign.as_view()),
    path('api/conversations/attachment-save', avatar_views.SaveAttachment.as_view())

    
]