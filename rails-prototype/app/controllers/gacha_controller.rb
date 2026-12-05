class GachaController < ApplicationController
  COST = 10

  def index
    @player = current_player
  end

  def draw
    player = current_player
    draw = player.with_lock do
      prize = draw_prize
      player.gacha_draws.create!(
        gacha_prize: prize,
        outcome_type: prize.outcome_type,
        capsule_color: prize.capsule_color,
        title: prize.title,
        store: prize.store,
        cost: COST,
        expires_on: prize.outcome_type.in?(%w[gold normal]) ? Date.current + 30.days : nil
      )
    end

    return head :unprocessable_entity unless draw

    render json: {
      type: draw.outcome_type,
      color: draw.capsule_color,
      title: draw.title,
      store: draw.store,
      expiry: draw.expires_on&.strftime("%Y/%m/%d"),
      points: player.reload.points
    }
  end

  private

  def current_player
    @current_player ||= GachaPlayer.find_by(id: session[:gacha_player_id]) || GachaPlayer.create!(points: 120).tap do |player|
      session[:gacha_player_id] = player.id
      @current_player = player
    end
  end

  def draw_prize
    prizes = GachaPrize.active.to_a
    roll = SecureRandom.random_number(prizes.sum(&:weight))

    prizes.find do |prize|
      roll -= prize.weight
      roll < 0
    end
  end
end
