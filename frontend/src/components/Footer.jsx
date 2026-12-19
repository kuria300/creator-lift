import { Link } from "react-router-dom";

const columns = [
  {
    title: "Product",
    links: [
      { name: "How it works", to: "/how-it-works" },
      { name: "Pricing", to: "/pricing" },
    ],
  },
  {
    title: "Company",
    links: [
      { name: "About", to: "/about" },
      { name: "Contact", to: "/contact" },
    ],
  },
  {
    title: "Get started",
    links: [
      { name: "Join as a creator", to: "/Signin/creator" },
      { name: "Join as a brand", to: "/Signin/brand" },
      { name: "Log in", to: "/login" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="border-t border-black/10 bg-white text-neutral-600">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 py-16 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div>
          <Link to="/" className="text-2xl font-semibold text-black">creatorLift</Link>
          <p className="mt-3 max-w-xs text-sm leading-relaxed">
            Brand deals with the payment held in escrow until the work is approved.
          </p>
        </div>

        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <p className="text-sm font-semibold text-black">{col.title}</p>
            <ul className="mt-4 space-y-3 text-sm">
              {col.links.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className="transition-colors hover:text-black">{link.name}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-black/10">
        <p className="mx-auto max-w-7xl px-6 py-6 text-xs text-neutral-400">
          © {new Date().getFullYear()} creatorLift. Payments in KES via M-Pesa.
        </p>
      </div>
    </footer>
  );
}
