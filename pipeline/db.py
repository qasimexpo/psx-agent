"""Postgres schema and write helpers for the SmartSarmaya pipeline.

The pipeline writes the market tables. The Next.js app on Vercel reads them
directly through a connection pooler, so every page view is a plain indexed
SELECT with no Python process in the path. The site itself writes only the
visitor tables: subscribers, profiles and holdings. Their schema still lives
here, so every table is created and locked down in one place.

Schema
------
stocks           one row per listed symbol: identity, halal flag, live quote,
                 and derived technicals
price_history    the last year of daily closes per symbol, for charts
market_index     daily index closes plus the latest intraday sparkline
movers           top gainers / losers / most active, replaced each run
sector_stats     advance-decline and turnover per sector
corporate_events AGM / EOGM / board meetings
payouts          dividend announcements and book closure windows
payout_history   every payout seen this year, kept for dividend income
news_items       Pakistan and global market headlines, replaced each run
news_archive     every headline ever seen, keyed by link, never deleted
top_picks        AI picks keyed by (timeframe, sector, pick_date) so history
                 accumulates instead of being overwritten
pick_track       per-pick entry price and running return, for the scorecard
daily_briefs     AI market brief, one per session per day
stock_notes      AI written commentary for each stock detail page
subscribers      newsletter signups (written by the site)
profiles         one row per signed-in user (written by the site)
holdings         each user's positions, one per symbol (written by the site)
trades           each user's recorded buys and sells (written by the site)
watchlist        symbols a user follows without holding them (written by the site)
price_alerts     one-shot price alerts: the site creates them, the market job fires them
"""

from __future__ import annotations

import json
import logging
import os
from contextlib import contextmanager
from datetime import date, datetime, timezone
from typing import Any, Iterable, Iterator

from dotenv import load_dotenv
from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    Integer,
    String,
    Text,
    UniqueConstraint,
    create_engine,
    delete,
    func,
    inspect,
    select,
    text,
)
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker
from sqlalchemy.types import JSON

logger = logging.getLogger("smartsarmaya.db")


class DatabaseUnavailableError(RuntimeError):
    """Raised when DATABASE_URL is missing or the database cannot be reached."""


class Base(DeclarativeBase):
    pass


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


# --------------------------------------------------------------------------
# models
# --------------------------------------------------------------------------
class Stock(Base):
    __tablename__ = "stocks"

    symbol: Mapped[str] = mapped_column(String(20), primary_key=True)
    name: Mapped[str] = mapped_column(String(256), default="")
    sector_code: Mapped[str] = mapped_column(String(8), default="", index=True)
    sector_name: Mapped[str] = mapped_column(String(128), default="")

    is_kmi: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    is_kmi30: Mapped[bool] = mapped_column(Boolean, default=False)
    is_kse100: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    is_etf: Mapped[bool] = mapped_column(Boolean, default=False)
    is_debt: Mapped[bool] = mapped_column(Boolean, default=False)

    # live quote
    ldcp: Mapped[float | None] = mapped_column(Float)
    open: Mapped[float | None] = mapped_column(Float)
    high: Mapped[float | None] = mapped_column(Float)
    low: Mapped[float | None] = mapped_column(Float)
    current_price: Mapped[float] = mapped_column(Float, default=0.0)
    change: Mapped[float] = mapped_column(Float, default=0.0)
    change_pct: Mapped[float] = mapped_column(Float, default=0.0)
    volume: Mapped[int] = mapped_column(Integer, default=0)
    quote_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    # derived technicals
    rsi_14: Mapped[float | None] = mapped_column(Float)
    sma_20: Mapped[float | None] = mapped_column(Float)
    sma_50: Mapped[float | None] = mapped_column(Float)
    sma_200: Mapped[float | None] = mapped_column(Float)
    support: Mapped[float | None] = mapped_column(Float)
    resistance: Mapped[float | None] = mapped_column(Float)
    high_52w: Mapped[float | None] = mapped_column(Float)
    low_52w: Mapped[float | None] = mapped_column(Float)
    change_1w_pct: Mapped[float | None] = mapped_column(Float)
    change_1m_pct: Mapped[float | None] = mapped_column(Float)
    change_3m_pct: Mapped[float | None] = mapped_column(Float)
    change_1y_pct: Mapped[float | None] = mapped_column(Float)
    volatility_pct: Mapped[float | None] = mapped_column(Float)
    avg_volume_30d: Mapped[int | None] = mapped_column(Integer)
    trend: Mapped[str] = mapped_column(String(32), default="")
    signal: Mapped[str] = mapped_column(String(24), default="")
    tech_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class MarketIndex(Base):
    __tablename__ = "market_index"
    __table_args__ = (UniqueConstraint("name", "day", name="uq_market_index_name_day"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(24), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    value: Mapped[float] = mapped_column(Float, default=0.0)
    change: Mapped[float] = mapped_column(Float, default=0.0)
    change_pct: Mapped[float] = mapped_column(Float, default=0.0)
    sparkline: Mapped[list[Any]] = mapped_column(JSON, default=list)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class Mover(Base):
    __tablename__ = "movers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kind: Mapped[str] = mapped_column(String(16), index=True)  # gainers|losers|most_active
    rank: Mapped[int] = mapped_column(Integer, default=0)
    symbol: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(256), default="")
    price: Mapped[float] = mapped_column(Float, default=0.0)
    change: Mapped[float] = mapped_column(Float, default=0.0)
    change_pct: Mapped[float] = mapped_column(Float, default=0.0)
    volume: Mapped[int] = mapped_column(Integer, default=0)
    is_kmi: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class SectorStat(Base):
    __tablename__ = "sector_stats"

    sector_code: Mapped[str] = mapped_column(String(8), primary_key=True)
    sector_name: Mapped[str] = mapped_column(String(128), default="")
    advance: Mapped[int] = mapped_column(Integer, default=0)
    decline: Mapped[int] = mapped_column(Integer, default=0)
    unchanged: Mapped[int] = mapped_column(Integer, default=0)
    turnover: Mapped[int] = mapped_column(Integer, default=0)
    market_cap_bn: Mapped[float] = mapped_column(Float, default=0.0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class CorporateEvent(Base):
    __tablename__ = "corporate_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), index=True)
    company: Mapped[str] = mapped_column(String(256), default="")
    event_type: Mapped[str] = mapped_column(String(32), default="")
    event_date: Mapped[date | None] = mapped_column(Date, index=True)
    event_time: Mapped[str] = mapped_column(String(16), default="")
    city: Mapped[str] = mapped_column(String(64), default="")
    period_end: Mapped[str] = mapped_column(String(32), default="")
    is_kmi: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class Payout(Base):
    __tablename__ = "payouts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), index=True)
    company: Mapped[str] = mapped_column(String(256), default="")
    sector_name: Mapped[str] = mapped_column(String(128), default="")
    payout: Mapped[str] = mapped_column(String(128), default="")
    announced_on: Mapped[date | None] = mapped_column(Date)
    book_closure_from: Mapped[date | None] = mapped_column(Date, index=True)
    book_closure_to: Mapped[date | None] = mapped_column(Date)
    is_kmi: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class NewsItem(Base):
    __tablename__ = "news_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    region: Mapped[str] = mapped_column(String(16), index=True)  # pakistan|global
    title: Mapped[str] = mapped_column(String(512), default="")
    snippet: Mapped[str] = mapped_column(Text, default="")
    source: Mapped[str] = mapped_column(String(128), default="")
    link: Mapped[str] = mapped_column(Text, default="")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class NewsArchive(Base):
    """Append-only copy of every headline, for studying news against prices later.

    news_items holds only the current feed and is replaced each run, so without
    this there is no history to look back on.
    """

    __tablename__ = "news_archive"
    __table_args__ = (UniqueConstraint("link", name="uq_news_archive_link"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    region: Mapped[str] = mapped_column(String(16), index=True)  # pakistan|global
    title: Mapped[str] = mapped_column(String(512), default="")
    snippet: Mapped[str] = mapped_column(Text, default="")
    source: Mapped[str] = mapped_column(String(128), default="")
    link: Mapped[str] = mapped_column(Text)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    first_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class TopPick(Base):
    __tablename__ = "top_picks"
    __table_args__ = (
        UniqueConstraint("timeframe", "sector", "pick_date", name="uq_top_picks_tf_sector_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    timeframe: Mapped[str] = mapped_column(String(16), index=True)
    sector: Mapped[str] = mapped_column(String(64), index=True)
    pick_date: Mapped[date] = mapped_column(Date, index=True)
    ai_response_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    model_used: Mapped[str] = mapped_column(String(64), default="")
    last_updated: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class PickTrack(Base):
    """Running scorecard: one row per symbol per sector/timeframe entry."""

    __tablename__ = "pick_track"
    __table_args__ = (
        UniqueConstraint("symbol", "timeframe", "sector", "entry_date", name="uq_pick_track_entry"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), index=True)
    timeframe: Mapped[str] = mapped_column(String(16), index=True)
    sector: Mapped[str] = mapped_column(String(64))
    entry_date: Mapped[date] = mapped_column(Date, index=True)
    entry_price: Mapped[float] = mapped_column(Float, default=0.0)
    exit_target: Mapped[float | None] = mapped_column(Float)
    last_price: Mapped[float] = mapped_column(Float, default=0.0)
    return_pct: Mapped[float] = mapped_column(Float, default=0.0)
    best_return_pct: Mapped[float] = mapped_column(Float, default=0.0)
    days_held: Mapped[int] = mapped_column(Integer, default=0)
    hit_target: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class PickArchive(Base):
    """Append-only research record of every pick the model produced (Sample B).

    top_picks is overwritten when a list is regenerated on the same day, and
    pick_track keeps only the first run's entries, so neither is a faithful
    log. This table gets one row per item per run, written before the list is
    published and never updated: a database trigger rejects UPDATE, DELETE and
    TRUNCATE. Items the code discarded (not in the compliant candidate list)
    and backfilled items are kept too, labelled by `source`.
    """

    __tablename__ = "pick_archive"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[str] = mapped_column(String(36), index=True)
    generated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    pick_date: Mapped[date] = mapped_column(Date, index=True)
    sector: Mapped[str] = mapped_column(String(64))
    timeframe: Mapped[str] = mapped_column(String(16))
    rank: Mapped[int | None] = mapped_column(Integer)  # position as published; None if discarded
    symbol: Mapped[str] = mapped_column(String(32))
    source: Mapped[str] = mapped_column(String(16))  # model | backfill | discarded
    model_used: Mapped[str] = mapped_column(String(64), default="")
    prompt_sha256: Mapped[str] = mapped_column(String(64), default="")  # system prompt version
    input_sha256: Mapped[str] = mapped_column(String(64), default="")  # full user prompt
    pick: Mapped[dict[str, Any] | None] = mapped_column(JSON)  # as published; None if discarded
    model_item: Mapped[Any] = mapped_column(JSON)  # the model's own item, untruncated
    archived_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class DailyBrief(Base):
    __tablename__ = "daily_briefs"
    __table_args__ = (UniqueConstraint("brief_date", "session", name="uq_brief_date_session"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    brief_date: Mapped[date] = mapped_column(Date, index=True)
    session: Mapped[str] = mapped_column(String(16), index=True)  # morning|closing
    headline: Mapped[str] = mapped_column(String(300), default="")
    summary: Mapped[str] = mapped_column(Text, default="")
    body_html: Mapped[str] = mapped_column(Text, default="")
    key_points: Mapped[list[Any]] = mapped_column(JSON, default=list)
    symbols: Mapped[list[Any]] = mapped_column(JSON, default=list)
    index_value: Mapped[float | None] = mapped_column(Float)
    index_change_pct: Mapped[float | None] = mapped_column(Float)
    model_used: Mapped[str] = mapped_column(String(64), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class PriceHistory(Base):
    """The last year of daily closes for one symbol, as [["YYYY-MM-DD", close, volume], ...].

    The technicals job already downloads this to compute indicators; keeping
    it costs one row per symbol and gives the site its price charts. One JSON
    row rather than a row per day keeps the daily write to ~500 upserts and
    the read for a whole portfolio to a single indexed lookup.
    """

    __tablename__ = "price_history"

    symbol: Mapped[str] = mapped_column(String(20), primary_key=True)
    series: Mapped[list[Any]] = mapped_column(JSON, default=list)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class StockNote(Base):
    __tablename__ = "stock_notes"

    symbol: Mapped[str] = mapped_column(String(20), primary_key=True)
    headline: Mapped[str] = mapped_column(String(300), default="")
    overview: Mapped[str] = mapped_column(Text, default="")
    bull_case: Mapped[str] = mapped_column(Text, default="")
    bear_case: Mapped[str] = mapped_column(Text, default="")
    verdict: Mapped[str] = mapped_column(String(32), default="")
    model_used: Mapped[str] = mapped_column(String(64), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class Subscriber(Base):
    """A newsletter signup.

    The only table a visitor's action writes to, so it holds the evidence of
    consent as well as the address: when they asked, which page they asked
    from, and when they confirmed. `confirm_token` is the single secret that
    proves ownership of the address; it is also what an unsubscribe link
    carries, so it is never shown on a page and never reused after the row is
    unsubscribed. A row is kept after unsubscribing rather than deleted, so a
    later send cannot resurrect an address someone has already refused.
    """

    __tablename__ = "subscribers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False)
    source: Mapped[str] = mapped_column(String(64), default="")
    confirm_token: Mapped[str] = mapped_column(String(64), nullable=False)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    unsubscribed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class Profile(Base):
    """A signed-in user, keyed by the Supabase Auth user id.

    Identity (email, sign-in method) stays in Supabase Auth; this holds only
    what the site shows. Deleting an account deletes this row and the user's
    holdings outright, since nothing here is needed once they leave.
    """

    __tablename__ = "profiles"

    user_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    display_name: Mapped[str] = mapped_column(String(80), default="")
    first_name: Mapped[str] = mapped_column(String(60), default="")
    last_name: Mapped[str] = mapped_column(String(60), default="")
    phone: Mapped[str] = mapped_column(String(24), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class Holding(Base):
    """One position in a user's portfolio: a symbol, a share count and an average cost.

    Buying more of a symbol already held merges into this row at a weighted
    average price, as a broker statement would show it. Every query is scoped
    by user_id taken from the verified session, never from the request.
    """

    __tablename__ = "holdings"
    __table_args__ = (UniqueConstraint("user_id", "symbol", name="uq_holdings_user_symbol"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    symbol: Mapped[str] = mapped_column(String(20))
    quantity: Mapped[float] = mapped_column(Float)
    avg_price: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class Trade(Base):
    """A buy or sell a user recorded. Holdings stay the running position.

    A sell stores the profit it realised against the average cost at that
    moment, so realised profit never changes when later trades move the
    average. A position entered before trades existed has no trades, and
    counts as held from before the first trade.
    """

    __tablename__ = "trades"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    symbol: Mapped[str] = mapped_column(String(20))
    side: Mapped[str] = mapped_column(String(4))  # buy|sell
    quantity: Mapped[float] = mapped_column(Float)
    price: Mapped[float] = mapped_column(Float)
    trade_date: Mapped[date] = mapped_column(Date)
    realized_pl: Mapped[float | None] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class WatchlistItem(Base):
    """A symbol a user follows without holding it."""

    __tablename__ = "watchlist"
    __table_args__ = (UniqueConstraint("user_id", "symbol", name="uq_watchlist_user_symbol"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    symbol: Mapped[str] = mapped_column(String(20))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class PayoutHistory(Base):
    """Every payout the exchange listed, kept after its book closure passes.

    `payouts` only holds the upcoming window, so without this there is no
    record of what a held stock paid. Rows are only ever added.
    """

    __tablename__ = "payout_history"
    __table_args__ = (
        UniqueConstraint("symbol", "payout", "book_closure_from", name="uq_payout_history"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), index=True)
    payout: Mapped[str] = mapped_column(String(128), default="")
    announced_on: Mapped[date | None] = mapped_column(Date)
    book_closure_from: Mapped[date] = mapped_column(Date, index=True)
    book_closure_to: Mapped[date | None] = mapped_column(Date)
    first_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class PriceAlert(Base):
    """Tell a user when a symbol trades above or below a price. Fires once.

    The site creates the row with the signed-in user's email; the market job
    stamps triggered_at the first time a quote crosses the target, and
    notified_at once the email has gone. A fired alert stays as a record
    until the user deletes it.
    """

    __tablename__ = "price_alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    email: Mapped[str] = mapped_column(String(320), default="")
    symbol: Mapped[str] = mapped_column(String(20), index=True)
    direction: Mapped[str] = mapped_column(String(5))  # above|below
    target: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)
    triggered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    triggered_price: Mapped[float | None] = mapped_column(Float)
    notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PageViewDaily(Base):
    """First-party page view counts: one row per Pakistan calendar day and path.

    The site's /api/pv route increments these; the pipeline only creates the
    table. Nothing that identifies a visitor is stored: no cookie, IP address
    or user agent, only the path and two counters. `visits` counts views that
    arrived from outside the site, which approximates the start of a visit
    without having to recognise the visitor.
    """

    __tablename__ = "page_views_daily"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    path: Mapped[str] = mapped_column(String(200), primary_key=True)
    views: Mapped[int] = mapped_column(Integer, default=0)
    visits: Mapped[int] = mapped_column(Integer, default=0)


# --------------------------------------------------------------------------
# engine
# --------------------------------------------------------------------------
_engine = None
_SessionLocal: sessionmaker[Session] | None = None


def get_database_url() -> str:
    load_dotenv()
    url = (os.environ.get("DATABASE_URL") or "").strip()
    if not url:
        raise DatabaseUnavailableError("Missing required environment variable: DATABASE_URL")
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    # Name the driver rather than leaving SQLAlchemy to choose one. 2.1 changed
    # the default DBAPI for a bare postgresql:// URL from psycopg2 to psycopg 3,
    # which is not a dependency here, and because requirements.txt allowed any
    # 2.x every scheduled run died on ModuleNotFoundError the day 2.1 shipped -
    # no commit of ours involved. An explicit driver cannot be moved that way.
    # A URL that already names one, or points at SQLite, is left alone.
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
    return url


def configure_engine(database_url: str | None = None) -> None:
    global _engine, _SessionLocal
    url = database_url or get_database_url()
    connect_args: dict[str, Any] = {}
    if url.startswith("postgresql") and "sslmode=" not in url:
        connect_args["sslmode"] = "require"
    _engine = create_engine(url, pool_pre_ping=True, connect_args=connect_args)
    _SessionLocal = sessionmaker(
        bind=_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )


def get_engine():
    if _engine is None:
        configure_engine()
    return _engine


@contextmanager
def session_scope() -> Iterator[Session]:
    if _SessionLocal is None:
        configure_engine()
    assert _SessionLocal is not None
    session = _SessionLocal()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


# --------------------------------------------------------------------------
# schema management
# --------------------------------------------------------------------------
_INDEX_STATEMENTS = (
    "CREATE INDEX IF NOT EXISTS ix_stocks_kmi_price ON stocks (is_kmi, current_price)",
    "CREATE INDEX IF NOT EXISTS ix_top_picks_lookup ON top_picks (timeframe, sector, pick_date DESC)",
    "CREATE INDEX IF NOT EXISTS ix_payouts_bc ON payouts (book_closure_from)",
    "CREATE INDEX IF NOT EXISTS ix_events_date ON corporate_events (event_date)",
    "CREATE INDEX IF NOT EXISTS ix_briefs_recent ON daily_briefs (brief_date DESC, session)",
    # The two lookups a send does: who is due an email, and whose token is this.
    "CREATE INDEX IF NOT EXISTS ix_subscribers_active ON subscribers (confirmed_at, unsubscribed_at)",
    "CREATE UNIQUE INDEX IF NOT EXISTS ux_subscribers_token ON subscribers (confirm_token)",
)


#: The roles Supabase's generated REST API runs requests as. `anon` is what
#: anyone holding the publishable key gets, and that key is public by design.
_API_ROLES = ("anon", "authenticated")


def _close_rest_api(conn) -> None:
    """Keep every table out of reach of a hosted provider's auto-generated API.

    Supabase serves the public schema over PostgREST and grants its API roles
    full rights on new tables by default. Nothing here uses that API - the site
    and the pipeline speak Postgres directly - so it is pure exposure, and it
    was measured: before this ran, the publishable key alone could read every
    subscriber's email and confirm token and insert rows into the table.

    Row level security with no policies denies the API roles everything. The
    connections this project makes own the tables, and an owner bypasses RLS,
    so the site and the pipeline are unaffected. The grants are revoked too,
    so a policy added carelessly later still opens nothing. On a host without
    these roles (a plain or local Postgres) only the RLS half applies, harmlessly.
    """
    # Only touch what is not already in place. ALTER TABLE and REVOKE take
    # strong locks, and this runs at the start of every job: done blindly it
    # deadlocked two jobs started together on 1 Oct 2026, and briefly blocked
    # the site's reads on every run. Once applied, it now takes no locks.
    names = [table.name for table in Base.metadata.sorted_tables]
    for (name,) in conn.execute(
        text("SELECT tablename FROM pg_tables WHERE schemaname = 'public' "
             "AND NOT rowsecurity AND tablename = ANY(:names)"),
        {"names": names},
    ):
        conn.execute(text(f'ALTER TABLE "{name}" ENABLE ROW LEVEL SECURITY'))
    present = [
        role for (role,) in conn.execute(
            text("SELECT rolname FROM pg_roles WHERE rolname = ANY(:roles)"),
            {"roles": list(_API_ROLES)},
        )
    ]
    if not present:
        return
    exposed = conn.execute(
        text("SELECT count(*) FROM information_schema.role_table_grants "
             "WHERE table_schema = 'public' AND grantee = ANY(:roles)"),
        {"roles": present},
    ).scalar()
    if not exposed:
        return
    roles = ", ".join(present)
    conn.execute(text(f"REVOKE ALL ON ALL TABLES IN SCHEMA public FROM {roles}"))
    conn.execute(text(f"REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM {roles}"))
    # And for tables created from now on, which would otherwise inherit grants.
    conn.execute(text(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM {roles}"))
    conn.execute(text(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM {roles}"))


def _migrate_legacy() -> None:
    """Bring a database created by the previous version up to this schema.

    The old top_picks table was unique on (timeframe, sector), which meant each
    day's picks overwrote the day before and no track record could exist. This
    adds pick_date and swaps the constraint, preserving existing rows by dating
    them today.
    """
    engine = get_engine()
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())

    if "top_picks" in tables:
        columns = {col["name"] for col in inspector.get_columns("top_picks")}
        with engine.begin() as conn:
            if "category" in columns and "timeframe" not in columns:
                # Pre-V6 layout; the shape changed too much to be worth keeping.
                conn.execute(text("DROP TABLE top_picks"))
                logger.info("Dropped pre-V6 top_picks table.")
            elif "pick_date" not in columns:
                conn.execute(
                    text("ALTER TABLE top_picks ADD COLUMN pick_date DATE")
                )
                conn.execute(
                    text("UPDATE top_picks SET pick_date = CURRENT_DATE WHERE pick_date IS NULL")
                )
                conn.execute(text("ALTER TABLE top_picks ALTER COLUMN pick_date SET NOT NULL"))
                conn.execute(
                    text(
                        "ALTER TABLE top_picks "
                        "DROP CONSTRAINT IF EXISTS uq_top_picks_timeframe_sector"
                    )
                )
                logger.info("Added pick_date to top_picks so history is retained.")
            if "model_used" not in columns and "top_picks" in tables:
                try:
                    conn.execute(
                        text("ALTER TABLE top_picks ADD COLUMN IF NOT EXISTS model_used VARCHAR(64) DEFAULT ''")
                    )
                except SQLAlchemyError:
                    pass
            # create_all only creates missing tables, so a table that predates
            # the dated constraint never received it. Without it every upsert
            # fails with "no unique or exclusion constraint matching the ON
            # CONFLICT specification", which is what stopped the picks job.
            if "category" not in columns and engine.dialect.name == "postgresql":
                constraints = {
                    item["name"] for item in inspector.get_unique_constraints("top_picks")
                }
                if "uq_top_picks_tf_sector_date" not in constraints:
                    conn.execute(
                        text(
                            "ALTER TABLE top_picks ADD CONSTRAINT uq_top_picks_tf_sector_date "
                            "UNIQUE (timeframe, sector, pick_date)"
                        )
                    )
                    logger.info("Added the dated unique constraint to top_picks.")

    # Profile fields added after accounts launched; create_all never adds a
    # column to a table that already exists.
    if "profiles" in tables:
        columns = {col["name"] for col in inspector.get_columns("profiles")}
        with engine.begin() as conn:
            for name, kind in (("first_name", "VARCHAR(60)"), ("last_name", "VARCHAR(60)"), ("phone", "VARCHAR(24)")):
                if name not in columns:
                    conn.execute(text(f"ALTER TABLE profiles ADD COLUMN {name} {kind} DEFAULT ''"))
                    logger.info("Added %s to profiles.", name)

    # ticker_data and news_and_events are superseded by stocks and news_items.
    with engine.begin() as conn:
        for legacy in ("ticker_data", "news_and_events"):
            if legacy in tables:
                conn.execute(text(f"DROP TABLE IF EXISTS {legacy}"))
                logger.info("Dropped superseded table %s.", legacy)


def init_db() -> None:
    """Create tables and indexes, and migrate an older database in place."""
    engine = get_engine()
    with _schema_lock(engine):
        _init_db(engine)


#: Arbitrary but fixed: the advisory lock id every job takes around schema setup.
_SCHEMA_LOCK_ID = 7_423_917_201


@contextmanager
def _schema_lock(engine) -> Iterator[None]:
    """Let concurrent jobs take turns at schema setup instead of deadlocking.

    Jobs overlap - a manual run beside a scheduled one, or two crons a few
    minutes apart - and each starts with DDL. A session-level advisory lock on
    its own connection makes the second wait for the first, which then finds
    nothing left to do. SQLite has no such thing and needs none.
    """
    if engine.dialect.name != "postgresql":
        yield
        return
    with engine.connect() as conn:
        conn.execute(text("SELECT pg_advisory_lock(:id)"), {"id": _SCHEMA_LOCK_ID})
        try:
            yield
        finally:
            conn.execute(text("SELECT pg_advisory_unlock(:id)"), {"id": _SCHEMA_LOCK_ID})


def _init_db(engine) -> None:
    try:
        _migrate_legacy()
        Base.metadata.create_all(bind=engine)
        with engine.begin() as conn:
            for statement in _INDEX_STATEMENTS:
                try:
                    conn.execute(text(statement))
                except SQLAlchemyError as exc:
                    logger.debug("Index statement skipped (%s): %s", statement, exc)
        # Its own transaction, and never swallowed: a lockdown that fails
        # quietly is worse than a job that stops and says so.
        if engine.dialect.name == "postgresql":
            with engine.begin() as conn:
                _close_rest_api(conn)
            with engine.begin() as conn:
                _make_append_only(conn, PickArchive.__tablename__)
        logger.info("Database schema is ready.")
    except SQLAlchemyError:
        logger.exception("Failed to initialise the database schema.")
        raise


def _make_append_only(conn, table: str) -> None:
    """Reject UPDATE, DELETE and TRUNCATE on a research table at the database level.

    Checks first and creates only what is missing, like _close_rest_api, so a
    normal run takes no locks.
    """
    has_function = conn.execute(
        text("SELECT 1 FROM pg_proc WHERE proname = 'reject_archive_change'")
    ).first()
    if not has_function:
        conn.execute(text(
            "CREATE FUNCTION reject_archive_change() RETURNS trigger LANGUAGE plpgsql AS $$ "
            "BEGIN RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP; END $$"
        ))
        # Keep it off the hosted REST API's /rpc list, like the tables.
        conn.execute(text("REVOKE EXECUTE ON FUNCTION reject_archive_change() FROM PUBLIC"))
    triggers = {
        f"{table}_no_change": "BEFORE UPDATE OR DELETE",
        f"{table}_no_truncate": "BEFORE TRUNCATE",
    }
    for name, event in triggers.items():
        exists = conn.execute(
            text("SELECT 1 FROM pg_trigger WHERE tgname = :name"), {"name": name}
        ).first()
        if exists:
            continue
        level = "STATEMENT" if "TRUNCATE" in event else "ROW"
        conn.execute(text(
            f'CREATE TRIGGER "{name}" {event} ON "{table}" '
            f"FOR EACH {level} EXECUTE FUNCTION reject_archive_change()"
        ))


# --------------------------------------------------------------------------
# writes
# --------------------------------------------------------------------------
def _is_postgres(session: Session) -> bool:
    return bool(session.bind) and session.bind.dialect.name == "postgresql"


def _upsert(session: Session, model, rows: list[dict[str, Any]], key: list[str]) -> int:
    """Insert or update on the given key columns.

    Uses the Postgres ON CONFLICT form in production. The portable fallback
    keeps the pipeline runnable against SQLite, which is how it is tested
    without database credentials.
    """
    if not rows:
        return 0

    if _is_postgres(session):
        # A multi-row INSERT requires every row to carry the same columns.
        # Callers legitimately send mixed shapes, such as a full indicator row
        # alongside a short "no history" row, so the batch is grouped by its
        # column signature and one statement is issued per group.
        groups: dict[frozenset[str], list[dict[str, Any]]] = {}
        for row in rows:
            groups.setdefault(frozenset(row), []).append(row)

        for columns, group in groups.items():
            stmt = pg_insert(model).values(group)
            update_cols = {
                name: stmt.excluded[name]
                for name in columns
                if name not in key
            }
            if update_cols:
                stmt = stmt.on_conflict_do_update(index_elements=key, set_=update_cols)
            else:
                stmt = stmt.on_conflict_do_nothing(index_elements=key)
            session.execute(stmt)
        return len(rows)

    for row in rows:
        conditions = [getattr(model, column) == row[column] for column in key]
        existing = session.execute(select(model).where(*conditions)).scalar_one_or_none()
        if existing is None:
            session.add(model(**row))
        else:
            for column, value in row.items():
                if column not in key:
                    setattr(existing, column, value)
    session.flush()
    return len(rows)


def _insert_many(session: Session, model, rows: list[dict[str, Any]]) -> None:
    if not rows:
        return
    if _is_postgres(session):
        session.execute(pg_insert(model).values(rows))
    else:
        session.add_all([model(**row) for row in rows])


def _insert_ignore(session: Session, model, rows: list[dict[str, Any]], key: list[str]) -> None:
    if not rows:
        return
    if _is_postgres(session):
        session.execute(
            pg_insert(model).values(rows).on_conflict_do_nothing(index_elements=key)
        )
        return
    for row in rows:
        conditions = [getattr(model, column) == row[column] for column in key]
        if session.execute(select(model).where(*conditions)).scalar_one_or_none() is None:
            session.add(model(**row))
    session.flush()


def upsert_stocks(rows: list[dict[str, Any]]) -> int:
    if not rows:
        return 0
    with session_scope() as session:
        return _upsert(session, Stock, rows, ["symbol"])


#: Trading days kept per symbol: about one calendar year.
PRICE_HISTORY_DAYS = 260


def history_row(symbol: str, series: Iterable[tuple[date, float, int]]) -> dict[str, Any]:
    """The price_history row for a symbol's end-of-day series (oldest first)."""
    closes = [[day.isoformat(), round(close, 2), int(volume)] for day, close, volume in series]
    return {
        "symbol": symbol,
        "series": closes[-PRICE_HISTORY_DAYS:],
        "updated_at": _utc_now(),
    }


def upsert_price_history(rows: list[dict[str, Any]]) -> int:
    if not rows:
        return 0
    with session_scope() as session:
        return _upsert(session, PriceHistory, rows, ["symbol"])


def upsert_index_snapshot(
    name: str, day: date, value: float, change: float, change_pct: float, sparkline: list[float]
) -> None:
    with session_scope() as session:
        _upsert(
            session,
            MarketIndex,
            [
                {
                    "name": name,
                    "day": day,
                    "value": value,
                    "change": change,
                    "change_pct": change_pct,
                    "sparkline": sparkline,
                    "updated_at": _utc_now(),
                }
            ],
            ["name", "day"],
        )


def upsert_index_history(name: str, history: Iterable[tuple[date, float]]) -> int:
    rows = [
        {"name": name, "day": day, "value": value, "sparkline": [], "updated_at": _utc_now()}
        for day, value in history
    ]
    if not rows:
        return 0
    with session_scope() as session:
        # Only fill days that are missing so today's live sparkline is not wiped.
        existing = {
            row[0]
            for row in session.execute(
                select(MarketIndex.day).where(MarketIndex.name == name)
            ).all()
        }
        fresh = [row for row in rows if row["day"] not in existing]
        if not fresh:
            return 0
        _insert_ignore(session, MarketIndex, fresh, ["name", "day"])
        return len(fresh)


def replace_movers(buckets: dict[str, list[dict[str, Any]]], halal: set[str]) -> int:
    rows: list[dict[str, Any]] = []
    now = _utc_now()
    for kind, items in buckets.items():
        for rank, item in enumerate(items, start=1):
            rows.append(
                {
                    "kind": kind,
                    "rank": rank,
                    "symbol": item["symbol"],
                    "name": item.get("name", ""),
                    "price": item.get("price", 0.0),
                    "change": item.get("change", 0.0),
                    "change_pct": item.get("change_pct", 0.0),
                    "volume": item.get("volume", 0),
                    "is_kmi": item["symbol"] in halal,
                    "updated_at": now,
                }
            )
    with session_scope() as session:
        session.execute(delete(Mover))
        _insert_many(session, Mover, rows)
    return len(rows)


def upsert_sector_stats(rows: list[dict[str, Any]]) -> int:
    if not rows:
        return 0
    payload = [{**row, "updated_at": _utc_now()} for row in rows]
    with session_scope() as session:
        return _upsert(session, SectorStat, payload, ["sector_code"])


def replace_corporate_events(rows: list[dict[str, Any]]) -> int:
    with session_scope() as session:
        session.execute(delete(CorporateEvent))
        _insert_many(session, CorporateEvent, rows)
    return len(rows)


def replace_payouts(rows: list[dict[str, Any]]) -> int:
    with session_scope() as session:
        session.execute(delete(Payout))
        _insert_many(session, Payout, rows)
    return len(rows)


def replace_news(rows: list[dict[str, Any]]) -> int:
    with session_scope() as session:
        # A failed regional feed returns no rows. Keep that region's last snapshot.
        regions = {row["region"] for row in rows}
        if not regions:
            return 0
        session.execute(delete(NewsItem).where(NewsItem.region.in_(regions)))
        _insert_many(session, NewsItem, rows)
    return len(rows)


def archive_news(rows: list[dict[str, Any]]) -> int:
    """Add headlines not archived before. Returns how many were new."""
    by_link = {row["link"]: row for row in rows if row.get("link")}
    if not by_link:
        return 0
    with session_scope() as session:
        seen = set(
            session.execute(
                select(NewsArchive.link).where(NewsArchive.link.in_(list(by_link)))
            ).scalars()
        )
        now = _utc_now()
        fresh = [
            {
                "region": row["region"],
                "title": row["title"],
                "snippet": row["snippet"],
                "source": row["source"],
                "link": link,
                "published_at": row["published_at"],
                "first_seen_at": now,
            }
            for link, row in by_link.items()
            if link not in seen
        ]
        # Ignore rather than insert: two overlapping jobs may archive the same link.
        _insert_ignore(session, NewsArchive, fresh, ["link"])
    return len(fresh)


def archive_payouts(rows: list[dict[str, Any]]) -> int:
    """Keep payouts not already archived; returns how many were offered.

    Rows without a book closure date are skipped: they cannot be placed in time.
    """
    fresh = [
        {
            "symbol": row["symbol"],
            "payout": row["payout"],
            "announced_on": row.get("announced_on"),
            "book_closure_from": row["book_closure_from"],
            "book_closure_to": row.get("book_closure_to"),
            "first_seen_at": _utc_now(),
        }
        for row in rows
        if row.get("book_closure_from")
    ]
    if not fresh:
        return 0
    with session_scope() as session:
        _insert_ignore(session, PayoutHistory, fresh, ["symbol", "payout", "book_closure_from"])
    return len(fresh)


def trigger_price_alerts() -> list[dict[str, Any]]:
    """Fire every untriggered alert whose symbol's quote has crossed its target.

    Each alert fires once: triggered_at is set in the same transaction that
    finds it, so a later run never fires it again.
    """
    fired: list[dict[str, Any]] = []
    with session_scope() as session:
        rows = session.execute(
            select(PriceAlert, Stock.current_price)
            .join(Stock, Stock.symbol == PriceAlert.symbol)
            .where(PriceAlert.triggered_at.is_(None), Stock.current_price > 0)
        ).all()
        now = _utc_now()
        for alert, price in rows:
            crossed = price >= alert.target if alert.direction == "above" else price <= alert.target
            if not crossed:
                continue
            alert.triggered_at = now
            alert.triggered_price = price
            fired.append(
                {
                    "id": alert.id,
                    "email": alert.email,
                    "symbol": alert.symbol,
                    "direction": alert.direction,
                    "target": alert.target,
                    "price": price,
                }
            )
    return fired


def mark_alerts_notified(ids: Iterable[int]) -> None:
    ids = list(ids)
    if not ids:
        return
    with session_scope() as session:
        for alert in session.execute(select(PriceAlert).where(PriceAlert.id.in_(ids))).scalars():
            alert.notified_at = _utc_now()


def upsert_top_picks(
    timeframe: str, sector: str, pick_date: date, payload: dict[str, Any], model_used: str = ""
) -> None:
    with session_scope() as session:
        _upsert(
            session,
            TopPick,
            [
                {
                    "timeframe": timeframe,
                    "sector": sector,
                    "pick_date": pick_date,
                    "ai_response_json": payload,
                    "model_used": model_used,
                    "last_updated": _utc_now(),
                }
            ],
            ["timeframe", "sector", "pick_date"],
        )


def archive_picks(rows: list[dict[str, Any]]) -> int:
    """Append one run's items to pick_archive. Insert only; never updates."""
    if not rows:
        return 0
    with session_scope() as session:
        session.add_all(PickArchive(**row, archived_at=_utc_now()) for row in rows)
    return len(rows)


def get_latest_picks(timeframe: str, sector: str) -> dict[str, Any] | None:
    with session_scope() as session:
        row = session.execute(
            select(TopPick)
            .where(TopPick.timeframe == timeframe, TopPick.sector == sector)
            .order_by(TopPick.pick_date.desc())
            .limit(1)
        ).scalar_one_or_none()
        if row is None:
            return None
        return {"pick_date": row.pick_date, "payload": row.ai_response_json or {}}


def upsert_brief(row: dict[str, Any]) -> None:
    with session_scope() as session:
        _upsert(session, DailyBrief, [{**row, "updated_at": _utc_now()}], ["brief_date", "session"])


def upsert_stock_notes(rows: list[dict[str, Any]]) -> int:
    if not rows:
        return 0
    payload = [{**row, "updated_at": _utc_now()} for row in rows]
    with session_scope() as session:
        return _upsert(session, StockNote, payload, ["symbol"])


def record_pick_entries(rows: list[dict[str, Any]]) -> int:
    """Insert new scorecard entries, ignoring symbols already tracked today."""
    if not rows:
        return 0
    with session_scope() as session:
        _insert_ignore(
            session,
            PickTrack,
            [{**row, "updated_at": _utc_now()} for row in rows],
            ["symbol", "timeframe", "sector", "entry_date"],
        )
    return len(rows)


def refresh_pick_track(prices: dict[str, float], today: date) -> dict[str, int]:
    """Mark every open pick to market and settle the ones that hit target."""
    updated = 0
    settled = 0
    with session_scope() as session:
        open_rows = session.execute(
            select(PickTrack).where(PickTrack.status == "open")
        ).scalars().all()

        for row in open_rows:
            price = prices.get(row.symbol)
            if price is None or price <= 0 or row.entry_price <= 0:
                continue
            return_pct = (price - row.entry_price) / row.entry_price * 100
            row.last_price = price
            row.return_pct = round(return_pct, 2)
            row.best_return_pct = round(max(row.best_return_pct, return_pct), 2)
            row.days_held = (today - row.entry_date).days
            row.updated_at = _utc_now()

            if row.exit_target and price >= row.exit_target:
                row.hit_target = True
                row.status = "hit_target"
                settled += 1
            elif row.days_held >= 365:
                row.status = "closed"
                settled += 1
            updated += 1

    return {"updated": updated, "settled": settled}


def scorecard(timeframe: str | None = None) -> dict[str, Any]:
    """Aggregate performance of every tracked pick."""
    with session_scope() as session:
        stmt = select(PickTrack)
        if timeframe:
            stmt = stmt.where(PickTrack.timeframe == timeframe)
        rows = session.execute(stmt).scalars().all()

    if not rows:
        return {"total": 0, "winners": 0, "hit_rate": 0.0, "avg_return": 0.0, "best": None}

    returns = [row.return_pct for row in rows]
    winners = sum(1 for value in returns if value > 0)
    best = max(rows, key=lambda row: row.return_pct)

    return {
        "total": len(rows),
        "winners": winners,
        "hit_rate": round(winners / len(rows) * 100, 1),
        "avg_return": round(sum(returns) / len(returns), 2),
        "targets_hit": sum(1 for row in rows if row.hit_target),
        "best": {
            "symbol": best.symbol,
            "return_pct": best.return_pct,
            "entry_date": best.entry_date.isoformat(),
        },
    }


def halal_universe(sector_codes: Iterable[str] | None = None, min_price: float = 1.0) -> list[dict[str, Any]]:
    """Shariah-compliant, liquid symbols, optionally limited to sector codes."""
    with session_scope() as session:
        stmt = select(Stock).where(
            Stock.is_kmi.is_(True),
            Stock.current_price >= min_price,
            Stock.is_etf.is_(False),
            Stock.is_debt.is_(False),
        )
        if sector_codes:
            stmt = stmt.where(Stock.sector_code.in_(list(sector_codes)))
        rows = session.execute(stmt.order_by(Stock.volume.desc())).scalars().all()

    return [
        {
            "symbol": row.symbol,
            "name": row.name,
            "sector_code": row.sector_code,
            "sector_name": row.sector_name,
            "price": row.current_price,
            "change_pct": row.change_pct,
            "volume": row.volume,
            "avg_volume_30d": row.avg_volume_30d,
            "rsi_14": row.rsi_14,
            "sma_50": row.sma_50,
            "sma_200": row.sma_200,
            "support": row.support,
            "resistance": row.resistance,
            "high_52w": row.high_52w,
            "low_52w": row.low_52w,
            "change_1m_pct": row.change_1m_pct,
            "change_1y_pct": row.change_1y_pct,
            "trend": row.trend,
            "signal": row.signal,
        }
        for row in rows
    ]


def price_lookup(symbols: Iterable[str] | None = None) -> dict[str, float]:
    with session_scope() as session:
        stmt = select(Stock.symbol, Stock.current_price).where(Stock.current_price > 0)
        if symbols:
            stmt = stmt.where(Stock.symbol.in_([s.strip().upper() for s in symbols]))
        return {symbol: price for symbol, price in session.execute(stmt).all()}


def recent_news(limit: int = 10, region: str | None = None) -> list[dict[str, Any]]:
    with session_scope() as session:
        stmt = select(NewsItem).order_by(NewsItem.id.asc())
        if region:
            stmt = stmt.where(NewsItem.region == region)
        rows = session.execute(stmt.limit(limit)).scalars().all()
    return [
        {
            "title": row.title,
            "snippet": row.snippet,
            "source": row.source,
            "link": row.link,
            "region": row.region,
        }
        for row in rows
    ]


def upcoming_events_for(symbols: Iterable[str], within_days: int = 45) -> dict[str, list[str]]:
    """Human readable upcoming events keyed by symbol, for prompt context."""
    wanted = {s.strip().upper() for s in symbols}
    if not wanted:
        return {}
    today = date.today()
    out: dict[str, list[str]] = {}

    with session_scope() as session:
        events = session.execute(
            select(CorporateEvent).where(
                CorporateEvent.symbol.in_(wanted),
                CorporateEvent.event_date.is_not(None),
                CorporateEvent.event_date >= today,
            )
        ).scalars().all()
        payouts = session.execute(
            select(Payout).where(
                Payout.symbol.in_(wanted),
                Payout.book_closure_from.is_not(None),
                Payout.book_closure_from >= today,
            )
        ).scalars().all()

    for event in events:
        if event.event_date and (event.event_date - today).days <= within_days:
            out.setdefault(event.symbol, []).append(
                f"{event.event_type} on {event.event_date.isoformat()}"
            )
    for payout in payouts:
        if payout.book_closure_from and (payout.book_closure_from - today).days <= within_days:
            out.setdefault(payout.symbol, []).append(
                f"payout {payout.payout}, book closure {payout.book_closure_from.isoformat()}"
            )
    return out


def latest_movers(limit: int = 3) -> dict[str, list[dict[str, Any]]]:
    """The current gainers, losers and most active, for the closing post."""
    out: dict[str, list[dict[str, Any]]] = {}
    with session_scope() as session:
        for kind in ("gainers", "losers", "most_active"):
            rows = (
                session.execute(
                    select(Mover)
                    .where(Mover.kind == kind)
                    .order_by(Mover.rank)
                    .limit(limit)
                )
                .scalars()
                .all()
            )
            out[kind] = [
                {
                    "symbol": row.symbol,
                    "name": row.name,
                    "price": row.price,
                    "change_pct": row.change_pct,
                    "is_kmi": row.is_kmi,
                }
                for row in rows
            ]
    return out


def tracked_positions(limit: int = 60) -> list[dict[str, Any]]:
    """Open tracked picks, best return first. Used by the weekly social post."""
    with session_scope() as session:
        rows = (
            session.execute(
                select(PickTrack)
                .where(PickTrack.status == "open")
                .order_by(PickTrack.return_pct.desc())
                .limit(limit)
            )
            .scalars()
            .all()
        )
        return [
            {
                "symbol": row.symbol,
                "timeframe": row.timeframe,
                "sector": row.sector,
                "entry_date": row.entry_date.isoformat(),
                "entry_price": row.entry_price,
                "last_price": row.last_price,
                "return_pct": row.return_pct,
                "days_held": row.days_held,
            }
            for row in rows
        ]


def freshness() -> dict[str, Any]:
    """Newest timestamp per kind of content, for the monitor job.

    The whole point of this function is the failure recorded in
    PROJECT-HISTORY section 3: a dead cron looks exactly like a working one
    unless something reads these values and complains.
    """
    with session_scope() as session:
        def newest(column):
            try:
                return session.execute(select(func.max(column))).scalar_one()
            except SQLAlchemyError:
                return None

        return {
            "quote_at": newest(Stock.quote_at),
            "tech_at": newest(Stock.tech_at),
            "brief_date": newest(DailyBrief.brief_date),
            "pick_date": newest(TopPick.pick_date),
            "note_at": newest(StockNote.updated_at),
            "event_at": newest(CorporateEvent.updated_at),
        }


def table_counts() -> dict[str, int]:
    """Row counts for every table, used by the pipeline health check."""
    models = [
        Stock, MarketIndex, Mover, SectorStat, CorporateEvent,
        Payout, NewsItem, TopPick, PickTrack, DailyBrief, StockNote,
    ]
    counts: dict[str, int] = {}
    with session_scope() as session:
        for model in models:
            try:
                counts[model.__tablename__] = session.execute(
                    select(func.count()).select_from(model)
                ).scalar_one()
            except SQLAlchemyError:
                counts[model.__tablename__] = -1
    return counts
