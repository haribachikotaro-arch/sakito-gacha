class CreateGachaPrototype < ActiveRecord::Migration[8.0]
  def change
    create_table :gacha_players do |t|
      t.integer :points, null: false, default: 120
      t.timestamps
    end

    create_table :gacha_prizes do |t|
      t.string :outcome_type, null: false
      t.string :capsule_color, null: false
      t.string :title, null: false
      t.string :store, null: false
      t.integer :weight, null: false
      t.boolean :active, null: false, default: true
      t.timestamps
    end

    create_table :gacha_draws do |t|
      t.references :gacha_player, null: false, foreign_key: true
      t.references :gacha_prize, null: false, foreign_key: true
      t.string :outcome_type, null: false
      t.string :capsule_color, null: false
      t.string :title, null: false
      t.string :store, null: false
      t.integer :cost, null: false
      t.date :expires_on
      t.timestamps
    end
  end
end