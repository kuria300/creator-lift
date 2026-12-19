import {useState } from "react"
import './App.css'
import { Routes, Route } from "react-router-dom"
import { Login } from "../src/pages/login/Login"
import { Home } from "./components/Home"
import Signin from '../src/pages/signin/Signin'
import ChooseRole from "../src/pages/roles/ChooseRole"
import ForgotPassword from "./pages/forgotpassword/ForgotPassword"
import ResetPassword from "./pages/resetpassword/ResetPassword"
import Dashboard from "./pages/dashboard/Dashboard"
import Deals from "../src/pages/deals/Deals"
import Offers from "../src/pages/offers/Offers"
import Message from "../src/pages/messages/Message"
import Support from "../src/pages/support/Support"
import Settings from "./pages/settings/Settings" 
import AppLayout from "./AppLayout"
import ProtectedRoute from "./ProtectedRoute"
import Brands from "./pages/brands/Brands"
import Brandsdetail from "./pages/brands/Brandsdetail"
import Payments from "./pages/Payments/Payments"
import AdminOverview from "./pages/admin/AdminOverview"
import AdminEscrows from "./pages/admin/AdminEscrows"
import AdminDisputes from "./pages/admin/AdminDisputes"
import AdminPayouts from "./pages/admin/AdminPayouts"
import Portfolio from "./pages/portfolio/Portfolio"
import BrandRequests from "./pages/requests/BrandRequests"
import BrandProposals from "./pages/proposals/BrandProposals"
import BrandMatches from "./pages/matches/BrandMatches"
import HowItWorks from "./pages/marketing/HowItWorks"
import Pricing from "./pages/marketing/Pricing"
import About from "./pages/marketing/About"
import Contact from "./pages/marketing/Contact"

function App() {  
 
  return (
    <>
   <Routes>
     <Route path="/" element={<Home />}/>
     <Route path="/how-it-works" element={<HowItWorks />}/>
     <Route path="/pricing" element={<Pricing />}/>
     <Route path="/about" element={<About />}/>
     <Route path="/contact" element={<Contact />}/>
     <Route path="/Login" element={<Login />}/>
     <Route path="/Signin/:role" element={<Signin />}/>
     <Route path="/choose-role" element={<ChooseRole />}/>
     <Route path="/forgot-password" element={<ForgotPassword />}/>
     <Route path="/reset-password/:uid/:token" element={<ResetPassword />}/>

     
    <Route element={<ProtectedRoute Roles={["creator", "brand"]} />}>
      <Route element={<AppLayout />}>
      <Route path="/dashboard" element={<Dashboard />}/>
      <Route path="/deal" element={<Deals />}/>
      <Route path="/offer" element={<Offers />}/>
      <Route path="/message" element={<Message />}/>
      <Route path='/browse' element={<Brands />}/>
      <Route path='/browse/:id' element={<Brandsdetail />}/>
      <Route path='/payments' element={<Payments />}/>
      </Route>
    </Route>

    {/* creator-only pages */}
    <Route element={<ProtectedRoute Roles={["creator"]} />}>
      <Route element={<AppLayout />}>
      <Route path="/portfolio" element={<Portfolio />}/>
      </Route>
    </Route>

    {/* brand-only pages: full lists behind the dashboard's "View more" links */}
    <Route element={<ProtectedRoute Roles={["brand"]} />}>
      <Route element={<AppLayout />}>
      <Route path="/requests" element={<BrandRequests />}/>
      <Route path="/proposals" element={<BrandProposals />}/>
      <Route path="/matches" element={<BrandMatches />}/>
      </Route>
    </Route>

    {/* account pages every signed-in role uses, admins included (sidebar links to both) */}
    <Route element={<ProtectedRoute Roles={["creator", "brand", "admin"]} />}>
      <Route element={<AppLayout />}>
      <Route path="/settings" element={<Settings />}/>
      <Route path="/support" element={<Support />}/>
      </Route>
    </Route>

    {/* admin area: same layout, its own guard (role === "admin" only) */}
    <Route element={<ProtectedRoute Roles={["admin"]} />}>
      <Route element={<AppLayout />}>
      <Route path="/admin" element={<AdminOverview />}/>
      <Route path="/admin/escrows" element={<AdminEscrows />}/>
      <Route path="/admin/disputes" element={<AdminDisputes />}/>
      <Route path="/admin/payouts" element={<AdminPayouts />}/>
      </Route>
    </Route>

    
    
    <Route path="*" element={<h1 className="text-center text-2xl font-bold mt-20">404 Not Found</h1>}/>
   </Routes>

    </>
  )
}

export default App
