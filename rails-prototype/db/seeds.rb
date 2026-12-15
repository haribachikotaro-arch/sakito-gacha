prizes = [
  ["gold", "KITランチ", "ラテラ", 2],
  ["purple", "カツ丼", "ラテラ", 1],
  ["purple", "カツカレー", "ラテラ", 1],
  ["red", "ハーゲンダッツ", "アクア", 2],
  ["blue", "たまご丼", "ラテラ", 1],
  ["blue", "カレーライス", "ラテラ", 1],
  ["orange", "フライドチキン", "アクア", 1],
  ["orange", "唐揚げ", "アクア", 1],
  ["green", "ドリンク（お茶・コーヒー・水）", "アクア", 2],
  ["green", "アイスクリーム（ハーゲンダッツ除く）", "アクア", 2],
  ["gray", "+1 pt", "次のガチャに使えます", 2],
  ["black", "景品なし", "ポイントは加算されません", 2]
]

outcomes = { "gray" => "none", "black" => "miss", "gold" => "gold" }

prizes.each do |color, title, store, weight|
  GachaPrize.find_or_initialize_by(title: title).update!(
    outcome_type: outcomes.fetch(color, "normal"),
    capsule_color: color,
    store: store,
    weight: weight,
    active: true
  )
end
