import React, { useState } from 'react'
import { Tag, Zap, User, Settings, HelpCircle, Home, CircleQuestionMark, Wallet, Building2, MessageCircle, Users, Lock, AlertTriangle, LayoutDashboard, FileText, FolderOpen } from 'lucide-react'
import { useAuth } from '../../context/context'
import { Link, NavLink } from 'react-router-dom'

const Sidebar = () => {
  const{isOpen, role, mobileNavOpen, setMobileNavOpen}=useAuth()
  // on phones the open slide-over always shows labels, whatever the desktop collapse state is
  const showLabels = isOpen || mobileNavOpen
  const closeMobileNav = () => setMobileNavOpen(false)

  const NAV_LINKS =[
    {
      id:1,
      to:'/dashboard',
      icon: Home,
      label: 'Home'
    },
    {
      id:2,
      to:'/deal',
      icon: Tag,
      label: 'Deals'
    },
    // /proposals is a brand-only route
    ...(role === 'brand' ? [{
      id:7,
      to:'/proposals',
      icon: FileText,
      label: 'Proposals'
    }] : []),
    {
      id:3,
      to:'/offer',
      icon: Zap,
      label: 'Offers'
    },
    // /portfolio is a creator-only route
    ...(role === 'creator' ? [{
      id:8,
      to:'/portfolio',
      icon: FolderOpen,
      label: 'Your Work'
    }] : []),
    {
      id:4,
      to:'/message',
      icon: MessageCircle,
      label: 'Messages'
    },
     {
      id:5,
      to: '/browse',
      icon: role === "brand" ? Users: Building2,
      label: role === "brand" ? 'Browse Creatoes' : "Browse Brands"
    },
     {
      id:6,
      to:'/payments',
      icon: Wallet,
      label: 'Payments'
    },
  
  ]

  // admins only see the escrow tools
  const ADMIN_LINKS = [
    { id: 1, to: '/admin', icon: LayoutDashboard, label: 'Overview', end: true },
    { id: 2, to: '/admin/escrows', icon: Lock, label: 'Deals & Escrows' },
    { id: 3, to: '/admin/disputes', icon: AlertTriangle, label: 'Disputes' },
    { id: 4, to: '/admin/payouts', icon: Wallet, label: 'Payouts' },
  ]
  const links = role === 'admin' ? ADMIN_LINKS : NAV_LINKS

  return (
   <>
   {/* phones: tap outside the open menu to close it (sits under the navbar so the menu button still works) */}
   {mobileNavOpen && (
     <div className="sm:hidden fixed inset-0 top-16 z-30 bg-black/30" onClick={closeMobileNav} aria-hidden="true" />
   )}
   <aside
  className={`fixed left-0 top-0 z-40 bg-white h-screen transition-all duration-300 border-r border-gray-200 ${isOpen ? "w-64" : "w-20"} ${mobileNavOpen ? "max-sm:w-72 max-sm:shadow-xl" : "max-sm:w-0 max-sm:overflow-hidden max-sm:border-r-0"}
  `}
>
  <div className="relative h-full w-full p-5 pt-8 flex flex-col">
        

        {/* Navigation items */}
        <nav className="mt-16 flex-1 overflow-y-auto scrollbar-hide">
          <ul className="flex flex-col gap-4">
            {links.map((link)=>{
             const { to, label, end } = link
             const Icon = link.icon
             return (
                <li key={to} className="group">
                  <NavLink
                    to={to}
                    end={end}
                    onClick={closeMobileNav}
                    className={({isActive})=>`flex items-center gap-x-6 p-2 rounded-xl transition-colors w-full h-full font-semibold text-sm 
                            ${isActive ? 'bg-blue-100/90 text-blue-600 shadow-sm': 'text-gray-500 hover:bg-blue-100/30 hover:text-gray-900'}`}
                  >
                    <Icon size={20} />
                    <span className={`${!showLabels && "hidden"} whitespace-nowrap origin-left duration-200`}>
                      {label}
                    </span>
                  </NavLink>
                </li>
              );
              })}
          </ul>
        </nav>

        {/* Bottom Section */}
        <div className='mt-auto pt-6 border-t border-gray-300'>
          <ul className='flex flex-col gap-4'>
            <NavLink to="/settings" onClick={closeMobileNav} className={({isActive})=>`flex items-center gap-x-2 p-2 rounded-xl transition-colors font-semibold text-sm 
                            ${isActive ? 'bg-blue-100/90 text-blue-600 shadow-sm': 'text-gray-500 hover:bg-blue-100/30 hover:text-gray-900'}`}>
              <Settings size={20} />
              <span className={`${!showLabels && "hidden"} whitespace-nowrap`}>Settings</span>
            </NavLink>
            <NavLink to="/support" onClick={closeMobileNav} className={({isActive})=>`flex items-center gap-x-2 p-2 rounded-xl transition-colors w-full h-full font-semibold text-sm 
                            ${isActive ? 'bg-blue-100/90 text-blue-600 shadow-sm': 'text-gray-500 hover:bg-blue-100/30 hover:text-gray-900'}`}>
              <CircleQuestionMark size={20} />
              <span className={`${!showLabels && "hidden"} whitespace-nowrap`}>Support</span>
            </NavLink>
          </ul>
        </div>
      </div>
    </aside>
   </>
  )
}

export default Sidebar
