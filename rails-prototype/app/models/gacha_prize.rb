class GachaPrize < ApplicationRecord
  scope :active, -> { where(active: true).where("weight > 0") }

  validates :title, :store, :outcome_type, :capsule_color, presence: true
  validates :weight, numericality: { only_integer: true, greater_than: 0 }
end