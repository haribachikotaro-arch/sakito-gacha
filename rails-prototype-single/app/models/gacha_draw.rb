class GachaDraw < ApplicationRecord
  belongs_to :gacha_player
  belongs_to :gacha_prize
end