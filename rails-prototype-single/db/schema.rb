# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.0].define(version: 2026_12_05_000000) do
  create_table "gacha_draws", force: :cascade do |t|
    t.integer "gacha_player_id", null: false
    t.integer "gacha_prize_id", null: false
    t.string "outcome_type", null: false
    t.string "capsule_color", null: false
    t.string "title", null: false
    t.string "store", null: false
    t.integer "cost", null: false
    t.date "expires_on"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["gacha_player_id"], name: "index_gacha_draws_on_gacha_player_id"
    t.index ["gacha_prize_id"], name: "index_gacha_draws_on_gacha_prize_id"
  end

  create_table "gacha_players", force: :cascade do |t|
    t.integer "points", default: 120, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
  end

  create_table "gacha_prizes", force: :cascade do |t|
    t.string "outcome_type", null: false
    t.string "capsule_color", null: false
    t.string "title", null: false
    t.string "store", null: false
    t.integer "weight", null: false
    t.boolean "active", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
  end

  add_foreign_key "gacha_draws", "gacha_players"
  add_foreign_key "gacha_draws", "gacha_prizes"
end
