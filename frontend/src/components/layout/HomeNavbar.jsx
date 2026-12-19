import React, { useState, useEffect } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Menu, X } from "lucide-react";
import Curtain from "../animations/Curtain";

const HomeNavbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const navigate = useNavigate()

  // once the page moves, give the bar a frosted background so it stays readable over content
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const NAV_LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

  return (
    <header className={`sticky top-0 left-0 w-full z-50 border-b transition-all duration-300 ${scrolled ? "border-black/10 bg-white/80 backdrop-blur-md" : "border-transparent bg-transparent max-sm:bg-white"}`}>
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-2 text-gray-900 font-semibold text-2xl">
          <span>creatorLift</span>
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden md:flex items-center gap-8 text-sm text-gray-600">
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.href}
              to={item.href}
              className={({ isActive }) => `transition hover:text-black ${isActive ? "text-black font-medium" : ""}`}
            >
              {item.label}
            </NavLink>
          ))}
        </div>

        {/* Desktop CTA */}
        <div className="hidden items-center gap-2 md:flex">
        <Curtain
          onClick= {()=>navigate('/login')}
          title='login'
          className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-white px-6 py-2 text-sm font-medium text-black transition hover:border-black"
        >
          Login
        </Curtain>

        <Curtain
         onClick= {()=>navigate('/choose-role')}
         title='register'
        color="#0ea5e9"
        className="rounded-full bg-black px-5 py-2 text-sm font-medium text-white transition hover:bg-sky-500"
        >
        Get started
      </Curtain>
      </div>

        {/* Mobile Menu Button */}
        <button
          className="md:hidden"
          onClick={() => setIsOpen(!isOpen)}
          aria-label={isOpen ? "Close menu" : "Open menu"}
          aria-expanded={isOpen}
        >
          {isOpen ? (
            <X className="text-gray-700" size={28} />
          ) : (
            <Menu className="text-gray-700" size={28} />
          )}
        </button>
      </nav>

      {/* Mobile Menu */}
      {isOpen && (
        <nav className="absolute top-16 w-full md:hidden border-t bg-white shadow-lg z-50">
          <div className="flex flex-col px-6 py-5 gap-5">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                onClick={() => setIsOpen(false)}
                className="text-gray-700 hover:text-black transition"
              >
                {item.label}
              </Link>
            ))}

            <button onClick={() => navigate("/choose-role")} className="mt-2 rounded-full bg-black px-5 py-3 text-white hover:bg-sky-500 transition">
              Join Now
            </button>
             <button onClick={() => navigate("/login")} className="rounded-full border border-black/15 bg-white px-5 py-3 text-sm font-medium text-black transition hover:border-black">
              Login
            </button>
          </div>
        </nav>
      )}
    </header>
  );
};

export default HomeNavbar;