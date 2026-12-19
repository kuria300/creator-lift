import { Check, X, Info, TriangleAlert, LoaderCircle } from "lucide-react";

// one round badge per toast type, in the app's colours
const STYLES = {
  success: { Icon: Check, badge: "bg-green-100 text-green-600" },
  error: { Icon: X, badge: "bg-red-100 text-red-600" },
  warning: { Icon: TriangleAlert, badge: "bg-amber-100 text-amber-600" },
  info: { Icon: Info, badge: "bg-sky-100 text-sky-600" },
};

const ToastIcon = ({ type, isLoading }) => {
  if (isLoading) return <LoaderCircle className="w-4 h-4 animate-spin text-sky-500" />;
  const style = STYLES[type] || STYLES.info;
  const Icon = style.Icon;
  return (
    <span className={`flex items-center justify-center w-5 h-5 rounded-full ${style.badge}`}>
      <Icon className="w-3 h-3" strokeWidth={3} />
    </span>
  );
};

export default ToastIcon;
