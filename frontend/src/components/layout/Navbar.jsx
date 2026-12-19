import React, { useEffect, useState } from "react";
import "../../App.css";
import main from "../../assets/logos/main.png";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/context";
import { Menu, MessageSquare, Bell, LogOut, User } from "lucide-react";
import { useUnreadNotification } from "../../hooks/useUnreadNotifications";
import NotificationList from "./NotificationList";

const Navbar = () => {
  const { user, Logout, avatarUrl, mobileNavOpen, setMobileNavOpen, isOpen: sidebarOpen, togglesidebar }= useAuth()

  // one toggle for every screen: phones (< sm, Tailwind 640px) open/close the slide-over, larger screens collapse/expand the sidebar
  const toggleMenu = () => {
    if (window.matchMedia('(min-width: 640px)').matches) togglesidebar()
    else setMobileNavOpen((open) => !open)
  }
   const [bellOpen, setBellOpen] = useState(false);
  const navigate = useNavigate()

  const {count: unread, items: notifications, MarkAllRead, markRead }=useUnreadNotification(user?.id)

const handleLogout = ()=>{
  Logout()
  navigate('/login')
}

useEffect(()=>{
  console.log(avatarUrl)
}, [])

  return (
    <header className="fixed top-0 left-0 bg-white/80 backdrop-blur-md w-full z-50 h-16 flex items-center">
      <div className="relative flex items-center w-full h-full">

        {/* Logo */}
        <span className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0 ms-2 sm:ms-5">
          <img
            src={main}
            alt="Logo"
            className="size-9 sm:size-12 object-contain rounded-3xl"
          />

          {/* collapsed rail (w-20) is narrower than logo + heading, so on >= sm the heading hides with the sidebar labels */}
          <h1 className={`font-semibold text-lg sm:text-2xl text-gray-900 whitespace-nowrap ${sidebarOpen ? "" : "sm:hidden"}`}>
            CreatorLift
          </h1>
        </span>

        {/* sidebar toggle: next to the heading on phones; on >= sm it sits just right of the sidebar's edge and follows its width */}
        <button
          type="button"
          onClick={toggleMenu}
          aria-label="Toggle menu"
          aria-expanded={mobileNavOpen || sidebarOpen}
          className={`ms-1 sm:ms-2 p-1.5 sm:p-2 rounded-lg text-gray-600 hover:bg-gray-100 sm:absolute sm:top-1/2 sm:-translate-y-1/2 transition-[left] duration-300 ${sidebarOpen ? "sm:left-64" : "sm:left-20"}`}
        >
          <Menu className="w-5 h-5 sm:w-6 sm:h-6" />
        </button>


        {/* Right Actions */}
        <div className="ml-auto flex items-center gap-0.5 sm:gap-2 md:gap-3">
          {/* Messages */}
          <Link to="/message" className="p-1.5 sm:p-2 hover:bg-gray-50 rounded-full relative transition-colors text-gray-500 hover:text-gray-900">
            <MessageSquare className="w-5 h-5" />
          </Link>


          {/* Notifications */}
          <div className="relative">
            <button
              onClick={() => setBellOpen((o) => !o)}
              className="relative p-1.5 sm:p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-full transition-colors"
              aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`}
            >
              <Bell className="w-5 h-5" />
              {unread > 0 && (
                <span className="absolute top-0 right-0 min-w-4 h-4 px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-auto mt-2 sm:w-96 bg-white border border-gray-200 rounded-xl shadow-lg p-3 z-50">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-semibold text-gray-900">Notifications</h4>
                  <button
                    onClick={MarkAllRead}
                    disabled={unread === 0}
                    className="text-xs text-blue-500 hover:underline disabled:opacity-40"
                  >
                    Mark all as read
                  </button>
                </div>
                <NotificationList
                  items={notifications}
                  onOpen={(note, to) => {
                    if (!note.is_read) markRead(note.id)
                    setBellOpen(false)
                    navigate(to)
                  }}
                />
              </div>
            )}
          </div>

          {/* Divider */}
          <div className="h-8 w-px bg-gray-200 mx-1 hidden md:block"/>


          {/* Profile */}
         {user && (
           <div className="flex items-center gap-1">
              <Link to="/settings" className="flex items-center gap-2 pl-2 pr-1 py-1 hover:bg-gray-50 rounded-full transition-colors">
                <span className="text-sm font-medium text-gray-700 hidden md:block">
                  {user.username || user.data?.username }
                </span>
                <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center border border-blue-100">
                  {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="h-full w-full object-cover rounded-full" />
              ) : (
                <User className="h-4 w-4 text-gray-500" />
              )}
                </div>
              </Link>

              {/* Logout */}
              <button
                onClick={handleLogout}
                className="p-2 text-gray-500 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors mr-2 sm:mr-6"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
         )}
        </div>

      </div>

    </header>
  );
};


export default Navbar;