Rails.application.routes.draw do
  root "gacha#index"
  post "/user/prizes/draw", to: "gacha#draw", defaults: { format: :json }
  get "/up", to: proc { [200, { "content-type" => "text/plain" }, ["ok"]] }
end