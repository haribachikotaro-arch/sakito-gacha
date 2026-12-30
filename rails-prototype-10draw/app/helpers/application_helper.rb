module ApplicationHelper
  def gacha_asset_url(name)
    path = "gacha/#{name}"
    version = Rails.public_path.join(path).mtime.to_i
    "/#{path}?v=#{version}"
  end
end
