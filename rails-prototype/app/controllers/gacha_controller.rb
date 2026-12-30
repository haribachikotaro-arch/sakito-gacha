class GachaController < ApplicationController
  COST = 10

  def index
    @player = current_player
  end

  def draw
    count = params.fetch(:count, 1)
    return head :unprocessable_entity unless count.is_a?(Integer) && [1, 10].include?(count)
    return head :unprocessable_entity if count == 10 && ENV["SAKITO_SINGLE_DRAW_ONLY"] == "true"

    player = current_player
    cost = COST * count
    response = player.with_lock do
      unlimited = ENV["SAKITO_UNLIMITED_POINTS"] == "true"
      next unless unlimited || player.points >= cost

      results = Array.new(count) { draw_result(record_draw(player, draw_prize)) }
      unless unlimited
        reward = results.count { |result| result[:type] == "none" }
        player.update!(points: player.points - cost + reward)
      end
      payload = count == 1 ? results.first : { results: results }
      payload.merge(points: player.points)
    end

    return head :unprocessable_entity unless response

    render json: response
  end

  private

  def record_draw(player, prize)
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

  def draw_result(draw)
    {
      type: draw.outcome_type,
      color: draw.capsule_color,
      title: draw.title,
      store: draw.store,
      expiry: draw.expires_on&.strftime("%Y/%m/%d")
    }
  end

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
