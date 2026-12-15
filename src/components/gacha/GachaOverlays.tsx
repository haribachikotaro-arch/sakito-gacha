export function GachaOverlays() {
  return (
    <>
      <div className="coin-spotlight" id="coinSpotlight" aria-hidden="true"></div>
      <div className="coin-stage" id="coinStage">
        <button className="coin-token" id="coinToken" type="button" aria-label="コイン。上にはじくと投入できます。Enterでも投げられます" hidden>
          <span className="coin-shell coin-ghost" aria-hidden="true">
            <span className="coin-face">
              <span className="coin-letter">S</span>
              <span className="coin-rim-label">SAKITO</span>
            </span>
          </span>
          <span className="coin-shell coin-gold" id="coinGold" aria-hidden="true">
            <span className="coin-face">
              <span className="coin-letter">S</span>
              <span className="coin-rim-label">SAKITO</span>
            </span>
          </span>
          <span className="coin-solid" id="coinSolid" aria-hidden="true">
            <span className="coin-shell coin-front">
              <span className="coin-face">
                <span className="coin-letter">S</span>
                <span className="coin-rim-label">SAKITO</span>
              </span>
            </span>
            <span className="coin-shell coin-back">
              <span className="coin-face">
                <span className="coin-letter">S</span>
                <span className="coin-rim-label">SAKITO</span>
              </span>
            </span>
            <span className="coin-edge" id="coinEdge"></span>
          </span>
        </button>
      </div>
      <div className="coin-gesture" id="coinGesture" aria-hidden="true" hidden>
        <svg className="pull-arrow" id="pullArrow" viewBox="0 0 64 120">
          <defs>
            <linearGradient id="gestureBrass" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#a4824b" />
              <stop offset=".32" stopColor="#d8b777" />
              <stop offset=".52" stopColor="#fff0bf" />
              <stop offset=".72" stopColor="#d3ae69" />
              <stop offset="1" stopColor="#9b7841" />
            </linearGradient>
          </defs>
          <path
            className="pull-arrow-shape"
            id="pullArrowShape"
            d="M28 3 H36 V95 L48 85 L52 90 L32 117 L12 90 L16 85 L28 95 Z"
          />
        </svg>
        <span id="gestureLabel">上にはじけ！</span>
      </div>

      <div className="reveal-layer" id="revealLayer" aria-hidden="true" hidden>
        <div className="reveal-glow" aria-hidden="true"></div>
        <div className="reveal-rays" aria-hidden="true"></div>
        <div className="batch-reveal" id="batchReveal" hidden></div>
        <div className="batch-archive" id="batchArchive" hidden></div>
        <div className="hero-capsule" id="heroCapsule" aria-hidden="true">
          <span className="shell shell-top"></span>
          <span className="shell shell-bottom"></span>
          <span className="capsule-seam"></span>
          <span className="capsule-stars" aria-hidden="true">
            {Array.from({ length: 8 }, (_, index) => (
              <span key={index} style={{ rotate: `${index * 45 + 12}deg` }}><i>✦</i></span>
            ))}
          </span>
          <div className="revealed-ticket" id="revealedTicket">
            <span className="revealed-ticket-mark" aria-hidden="true">S</span>
            <div className="revealed-ticket-copy">
              <span className="revealed-ticket-brand" aria-hidden="true">SAKITO</span>
              <span id="revealName"></span>
              <span className="revealed-ticket-store" id="revealStore"></span>
            </div>
          </div>
        </div>
        <p className="reveal-word" id="revealWord" aria-hidden="true"></p>
      </div>
      <button className="skip-action" id="skipButton" type="button" hidden>スキップ</button>

      <dialog className="result-dialog" id="resultDialog" aria-labelledby="resultTitle">
        <div className="result-brand" aria-hidden="true">SAKITO</div>
        <button className="dialog-close" id="closeResultButton" aria-label="結果を閉じる" type="button">×</button>
        <section id="batchResult" aria-labelledby="batchResultTitle" hidden>
          <h1 id="batchResultTitle">10連ガチャの結果</h1>
          <ol className="batch-tickets" id="batchTickets"></ol>
        </section>
        <div className="result-ticket" id="resultTicket">
          <span className="ticket-crest" aria-hidden="true">S</span>
          <p className="ticket-kind" id="resultKind">引換券</p>
          <h1 id="resultTitle"></h1>
          <p className="ticket-store" id="resultStore"></p>
          <p className="ticket-expiry" id="resultExpiry"></p>
        </div>
        <div className="result-actions">
          <button type="button" className="collection-action" id="resultCollectionButton" hidden>
            チケットを見る
          </button>
          <button type="button" className="main-action" id="againButton">
            もう一回 <span>10 pt</span>
          </button>
        </div>
      </dialog>

      <dialog className="collection-dialog" id="collectionDialog" aria-labelledby="collectionTitle">
        <button className="dialog-close" id="closeCollectionButton" type="button" aria-label="一覧を閉じる">×</button>
        <h2 id="collectionTitle">獲得した引換券</h2>
        <div id="collectionList"></div>
      </dialog>
      <p className="toast" id="toast" role="status" hidden></p>
      <div className="sr-only" id="liveRegion" aria-live="polite" aria-atomic="true"></div>
    </>
  );
}
