const initialPoints = typeof window !== "undefined" && window.SAKITO_UNLIMITED_POINTS ? "∞" : "120";

export function GachaHeader() {
  return (
    <header className="header">
      <div className="header-status">
        <a className="wordmark" href="./" aria-label="SAKITO ガチャ">
          SAKITO<span>ガチャ</span>
        </a>
      </div>
      <div className="header-tools">
        <button
          className="icon-button"
          id="settingsButton"
          type="button"
          aria-label="設定"
          aria-controls="settingsPanel"
          aria-expanded="false"
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 7h16M4 17h16" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="9" cy="7" r="3" fill="var(--paper)" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="15" cy="17" r="3" fill="var(--paper)" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
        <p className="balance" aria-label="所持ポイント">
          <strong id="pointsValue">{initialPoints}</strong>
          <span>pt</span>
        </p>
      </div>
      <section className="settings-panel" id="settingsPanel" aria-label="設定" hidden>
        <label>
          <span>効果音</span>
          <input type="checkbox" id="soundToggle" role="switch" />
        </label>
        <label>
          <span>音量</span>
          <input type="range" id="volume" min="0" max="100" defaultValue="40" aria-label="音量" />
        </label>
        <button type="button" id="collectionButton">
          獲得した引換券 <span id="collectionCount">0</span>
        </button>
        <div className="debug-controls" id="debugPanel" hidden>
          <label>
            抽選結果
            <select id="demoMode">
              <option value="random">ランダム</option>
              <option value="gold">当たり</option>
              <option value="normal">通常</option>
              <option value="none">はずれ（+1 pt）</option>
              <option value="miss">はずれ（景品なし）</option>
              <option value="error">通信エラー</option>
            </select>
          </label>
          <button type="button" id="resetButton">データをリセット</button>
        </div>
      </section>
    </header>
  );
}
