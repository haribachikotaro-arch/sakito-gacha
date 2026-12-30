export function GachaMachine({ previewCount }: { previewCount?: 1 | 10 } = {}) {
  const selectedCount = previewCount ?? (typeof window === "undefined" ? undefined : window.SAKITO_SELECTED_DRAW_COUNT);
  return (
    <main className="playground" aria-label="引換券ガチャ">
      <ol className="flow-steps" id="flowSteps" aria-label="ガチャの進行">
        <li data-step="coin">コイン</li>
        <li data-step="insert">投入</li>
        <li data-step="turn">回転</li>
        <li data-step="eject">排出</li>
      </ol>
      <div className="scene" id="scene">
        <div className="ground" aria-hidden="true"></div>
        <div className="machine" id="machine" aria-label="角型ケースのガチャ本体">
          <div className="case-roof" aria-hidden="true">
            <span className="roof-name">SAKITO</span>
          </div>
          <div className="glass-case" id="glassCase">
            <canvas id="capsuleCanvas" aria-label="ケースの底に積み重なったカプセル"></canvas>
            <div className="glass-shine" aria-hidden="true"></div>
            <div className="glass-foot" aria-hidden="true"></div>
          </div>
          <div className="case-collar" aria-hidden="true"></div>
          <div className="cabinet">
            <div className="cabinet-top" aria-hidden="true"></div>
            <i className="screw screw-left" aria-hidden="true"></i>
            <i className="screw screw-right" aria-hidden="true"></i>

            <div className="handle-mount">
              <button
                type="button"
                className="handle"
                id="handle"
                disabled
                aria-label="コイン投入後にレバーが自動で回転します"
              >
                <span className="handle-dial" aria-hidden="true">
                  <span className="handle-grip"></span>
                  <span className="handle-pin"></span>
                </span>
              </button>
              <button
                type="button"
                className="coin-slot"
                id="coinSlot"
                aria-label="レバー上端のアーチ型コイン投入口。キーボードではEnterでコインを投げる"
              >
                <span className="slot-hood" aria-hidden="true"></span>
                <span className="slot-lip" aria-hidden="true"></span>
                <span className="slot-slit" aria-hidden="true"></span>
              </button>
            </div>
            <div className="outlet-frame" aria-hidden="true">
              <div className="outlet" id="outlet">
                <span className="outlet-flap" id="outletFlap"></span>
              </div>
              <div className="outlet-tray"></div>
            </div>
            <div className="cabinet-foot" aria-hidden="true"></div>
          </div>
          <div className="machine-plinth" aria-hidden="true"></div>
        </div>
      </div>
      <div className="play-controls">
        <p className="status" id="statusText" role="status" aria-live="polite"> </p>
        <button className={`coin-action${selectedCount === 1 ? " coin-issue-action" : ""}`} id="coinButton" type="button" hidden={selectedCount === 10}>
          <span className="small-coin" aria-hidden="true" hidden={selectedCount === 1}>S</span>
          <span>{selectedCount === 1 ? "コインを出す" : "1回まわす"}</span>
          <span className="button-cost" hidden={selectedCount === 1}>10 pt</span>
        </button>
        <button className={`coin-action batch-action${selectedCount === 10 ? " coin-issue-action" : ""}`} id="batchButton" type="button" hidden>
          <span className="small-coin" aria-hidden="true" hidden={selectedCount === 10}>10</span>
          <span>{selectedCount === 10 ? "コインを出す" : "10回まわす"}</span>
          <span className="button-cost" hidden={selectedCount === 10}>100 pt</span>
        </button>
        <button className="cancel-action" id="cancelCoinButton" type="button" hidden>やめる</button>
      </div>
    </main>
  );
}
