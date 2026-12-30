class GachaPlayer < ApplicationRecord
  has_many :gacha_draws, dependent: :delete_all

  validates :points, numericality: { only_integer: true, greater_than_or_equal_to: 0 }
end