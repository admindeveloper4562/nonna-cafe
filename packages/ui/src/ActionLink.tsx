import type { AnchorHTMLAttributes } from "react";
import "./action-link.css";

type ActionLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  appearance?: "solid" | "outline";
};

export function ActionLink({ appearance = "solid", className = "", ...props }: ActionLinkProps) {
  const classes = ["action-link", "action-link--" + appearance, className]
    .filter(Boolean)
    .join(" ");

  return <a {...props} className={classes} />;
}
