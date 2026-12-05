FROM ruby:3.3-slim

ENV RAILS_ENV=development BUNDLE_PATH=/usr/local/bundle
WORKDIR /app

RUN apt-get update -qq && apt-get install -y --no-install-recommends build-essential libsqlite3-dev && rm -rf /var/lib/apt/lists/*

COPY Gemfile Gemfile.lock ./
RUN bundle install
COPY . .

EXPOSE 3000
CMD ["sh", "-lc", "rm -f /tmp/rails-prototype.pid && bin/rails db:prepare db:seed && bin/rails server --pid /tmp/rails-prototype.pid -b 0.0.0.0 -p 3000"]
