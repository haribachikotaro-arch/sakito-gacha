import type { ReactNode } from "react";
import "../../styles/sakito-preview.css";
import "../../../../rails-prototype/sakito-integration.css";
import "../../styles/sakito-storybook.css";

export default function PrizeLayout({ children }: { children: ReactNode }) {
  return (
    <div className="sakito-preview">
      <header className="sakito-preview-bar">
        <div className="sakito-preview-container sakito-preview-top">
          <a href="/user/prizes/new">SAKITO</a>
          <a className="sakito-preview-tickets" href="/user/prizes">マイ引換券</a>
        </div>
      </header>
      <main className="sakito-preview-container sakito-preview-main">{children}</main>
      <footer className="sakito-preview-bar sakito-preview-footer">
        <div className="sakito-preview-container">SAKITO</div>
      </footer>
    </div>
  );
}
