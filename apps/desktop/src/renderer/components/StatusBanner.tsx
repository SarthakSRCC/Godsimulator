import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

interface StatusBannerProps {
  readonly tone: "info" | "success" | "warning" | "error";
  readonly title: string;
  readonly message: string;
  readonly action?: React.ReactNode;
}

export function StatusBanner({ tone, title, message, action }: StatusBannerProps) {
  const Icon = tone === "success" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return (
    <div className={`status-banner status-banner--${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon size={18} aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        <p>{message}</p>
      </div>
      {action ? <div className="status-banner__action">{action}</div> : null}
    </div>
  );
}

