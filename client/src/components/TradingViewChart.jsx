import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
} from 'lightweight-charts';
import { BarChart2, CandlestickChart as CandlestickIcon, Table, TrendingUp } from 'lucide-react';
import { formatMoneyDisplay } from '../lib/formatters.js';
import { mixCssColors, readCssThemeVariables, withAlpha } from '../lib/theme.js';
import { DataSourceBadge } from './ui/DataSourceBadge.jsx';
import { DataTable } from './ui/DataTable.jsx';
import { Modal } from './ui/Modal.jsx';

const RANGES = ['1D', '1W', '1M', '3M', '1Y', '5Y'];

const TABLE_COLUMNS = [
  {
    key: 'time',
    header: 'Date / Time',
    render: (t) =>
      new Date(t * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
  },
  {
    key: 'open',
    header: 'Open',
    align: 'right',
    cellClassName: 'tabular-nums',
    render: (v) => formatMoneyDisplay(v, 2),
  },
  {
    key: 'high',
    header: 'High',
    align: 'right',
    cellClassName: 'tabular-nums',
    render: (v) => formatMoneyDisplay(v, 2),
  },
  {
    key: 'low',
    header: 'Low',
    align: 'right',
    cellClassName: 'tabular-nums',
    render: (v) => formatMoneyDisplay(v, 2),
  },
  {
    key: 'close',
    header: 'Close',
    align: 'right',
    cellClassName: 'font-semibold tabular-nums',
    render: (v) => formatMoneyDisplay(v, 2),
  },
  {
    key: 'volume',
    header: 'Volume',
    align: 'right',
    cellClassName: 'tabular-nums text-content-muted',
    render: (v) => Number(v || 0).toLocaleString('en-US'),
  },
];

function formatCandlesForChart(candles) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  const seenTimes = new Set();
  const sorted = [...candles]
    .map((c) => {
      const timeInSec =
        typeof c.time === 'number'
          ? c.time > 1e11
            ? Math.floor(c.time / 1000)
            : Math.floor(c.time)
          : Math.floor(new Date(c.time).getTime() / 1000);
      return {
        time: timeInSec,
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
        volume: Number(c.volume || 0),
        rawTime: c.time,
      };
    })
    .filter((c) => !Number.isNaN(c.time) && Number.isFinite(c.close))
    .sort((a, b) => a.time - b.time);

  const deduplicated = [];
  for (const c of sorted) {
    if (!seenTimes.has(c.time)) {
      seenTimes.add(c.time);
      deduplicated.push(c);
    }
  }
  return deduplicated;
}

function computeSMA(candles, period) {
  if (!Array.isArray(candles) || candles.length < period) return [];
  const result = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i += 1) {
    sum += candles[i].close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) {
      result.push({ time: candles[i].time, value: Number((sum / period).toFixed(4)) });
    }
  }
  return result;
}

function computeEMA(candles, period) {
  if (!Array.isArray(candles) || candles.length < period) return [];
  const k = 2 / (period + 1);
  let ema = candles.slice(0, period).reduce((acc, c) => acc + c.close, 0) / period;
  const result = [{ time: candles[period - 1].time, value: Number(ema.toFixed(4)) }];
  for (let i = period; i < candles.length; i += 1) {
    ema = candles[i].close * k + ema * (1 - k);
    result.push({ time: candles[i].time, value: Number(ema.toFixed(4)) });
  }
  return result;
}

function formatCompactVolume(vol) {
  const num = Number(vol || 0);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toLocaleString('en-US');
}

function getChartThemeOptions(colors, range) {
  const darkGridColor = withAlpha(colors.textMuted, 0.14);
  return {
    layout: {
      background: { type: ColorType.Solid, color: withAlpha(colors.card, 0.45) },
      textColor: colors.textMuted,
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 11,
    },
    grid: {
      vertLines: { color: darkGridColor },
      horzLines: { color: darkGridColor },
    },
    crosshair: {
      vertLine: {
        color: colors.accent,
        width: 1,
        style: 2,
        labelBackgroundColor: colors.accent,
      },
      horzLine: {
        color: colors.accent,
        width: 1,
        style: 2,
        labelBackgroundColor: colors.accent,
      },
    },
    rightPriceScale: {
      borderColor: colors.border,
      scaleMargins: { top: 0.1, bottom: 0.25 },
    },
    timeScale: {
      borderColor: colors.border,
      timeVisible: range === '1D' || range === '1W',
      secondsVisible: false,
    },
  };
}

function setupIndicators(chart, formattedCandles, indicators, colors) {
  if (indicators.sma20) {
    const smaData = computeSMA(formattedCandles, 20);
    if (smaData.length > 0) {
      const smaSeries = chart.addSeries(LineSeries, {
        color: mixCssColors(colors.loss, colors.profit, 0.45),
        lineWidth: 1.5,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      smaSeries.setData(smaData);
    }
  }
  if (indicators.ema50) {
    const emaData = computeEMA(formattedCandles, 50);
    if (emaData.length > 0) {
      const emaSeries = chart.addSeries(LineSeries, {
        color: mixCssColors(colors.accent, colors.profit, 0.45),
        lineWidth: 1.5,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      emaSeries.setData(emaData);
    }
  }
}

function setupSeries(chart, chartType, formattedCandles, indicators, colors) {
  let mainSeries;
  if (chartType === 'candlestick') {
    mainSeries = chart.addSeries(CandlestickSeries, {
      upColor: colors.profit,
      downColor: colors.loss,
      borderVisible: false,
      wickUpColor: colors.profit,
      wickDownColor: colors.loss,
    });
    mainSeries.setData(formattedCandles);
  } else {
    mainSeries = chart.addSeries(AreaSeries, {
      topColor: withAlpha(colors.accent, 0.48),
      bottomColor: withAlpha(colors.accent, 0.02),
      lineColor: mixCssColors(colors.accent, colors.text, 0.25),
      lineWidth: 2.5,
    });
    mainSeries.setData(
      formattedCandles.map((c) => ({
        time: c.time,
        value: c.close,
      })),
    );
  }

  setupIndicators(chart, formattedCandles, indicators, colors);

  if (indicators.volume) {
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    volumeSeries.setData(
      formattedCandles.map((c) => ({
        time: c.time,
        value: c.volume || 0,
        color: c.close >= c.open ? withAlpha(colors.profit, 0.35) : withAlpha(colors.loss, 0.35),
      })),
    );
  }

  return mainSeries;
}

const INDICATOR_TOGGLES = [
  { key: 'volume', label: 'Vol', dotColor: 'bg-gain' },
  { key: 'sma20', label: 'SMA 20', dotColor: 'bg-warn' },
  {
    key: 'ema50',
    label: 'EMA 50',
    dotStyle: { backgroundColor: 'color-mix(in srgb, var(--accent) 55%, var(--profit))' },
  },
];

function ChartToolbar({
  chartType,
  setChartType,
  indicators,
  onToggleIndicator,
  range,
  onRangeChange,
  onOpenTableModal,
  source,
  asOf,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border-subtle px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-xl liquid-glass-subtle p-0.5">
          <button
            type="button"
            onClick={() => setChartType('candlestick')}
            aria-label="Candlestick chart view"
            aria-pressed={chartType === 'candlestick'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              chartType === 'candlestick'
                ? 'liquid-pill text-brand'
                : 'text-content-secondary hover:text-content-primary'
            }`}
          >
            <CandlestickIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Candles</span>
          </button>
          <button
            type="button"
            onClick={() => setChartType('area')}
            aria-label="Area line chart view"
            aria-pressed={chartType === 'area'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              chartType === 'area'
                ? 'liquid-pill text-brand'
                : 'text-content-secondary hover:text-content-primary'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Line</span>
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-xl liquid-glass-subtle p-0.5">
          {INDICATOR_TOGGLES.map((ind) => {
            const active = Boolean(indicators[ind.key]);
            return (
              <button
                key={ind.key}
                type="button"
                onClick={() => onToggleIndicator(ind.key)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'liquid-pill text-content-primary'
                    : 'text-content-muted hover:text-content-primary'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${ind.dotColor || ''}`}
                  style={ind.dotStyle}
                  aria-hidden="true"
                />
                <span>{ind.label}</span>
              </button>
            );
          })}
        </div>

        {source ? <DataSourceBadge source={source} asOf={asOf} compact /> : null}
      </div>

      <div className="flex items-center gap-1.5">
        <div
          role="group"
          aria-label="Chart timeframe"
          className="flex items-center gap-0.5 rounded-xl liquid-glass-subtle p-0.5"
        >
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onRangeChange?.(r)}
              aria-pressed={range === r}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                range === r
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-content-secondary hover:bg-[var(--glass-bg-hover)] hover:text-content-primary'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenTableModal}
          aria-label="View price history data table"
          title="View price history table"
          className="rounded-xl liquid-glass-subtle p-1.5 text-content-secondary hover:border-border-strong hover:text-content-primary transition-colors"
        >
          <Table className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function OhlcvLegendStrip({ activeCandle, isHovering }) {
  const hasCandle = activeCandle && Number.isFinite(activeCandle.close);
  if (!hasCandle) return null;

  const isUp = activeCandle.close >= activeCandle.open;
  const barDiff = activeCandle.close - activeCandle.open;
  const barPct = activeCandle.open > 0 ? (barDiff / activeCandle.open) * 100 : 0;
  const timeText = activeCandle.time
    ? new Date(activeCandle.time * 1000).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-[var(--glass-bg-subtle)] backdrop-blur-sm px-4 py-1.5 text-xs tabular-nums">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-[11px] font-medium text-content-muted">
          {isHovering ? 'Cursor' : 'Latest'} {timeText ? `(${timeText})` : ''}
        </span>
        <span className="text-content-muted">
          O{' '}
          <strong className="font-semibold text-content-primary">
            {formatMoneyDisplay(activeCandle.open, 2)}
          </strong>
        </span>
        <span className="text-content-muted">
          H{' '}
          <strong className="font-semibold text-content-primary">
            {formatMoneyDisplay(activeCandle.high, 2)}
          </strong>
        </span>
        <span className="text-content-muted">
          L{' '}
          <strong className="font-semibold text-content-primary">
            {formatMoneyDisplay(activeCandle.low, 2)}
          </strong>
        </span>
        <span className="text-content-muted">
          C{' '}
          <strong className={`font-semibold ${isUp ? 'text-gain-text' : 'text-loss-text'}`}>
            {formatMoneyDisplay(activeCandle.close, 2)}
          </strong>
        </span>
        <span className="text-content-muted">
          Vol{' '}
          <strong className="font-semibold text-content-primary">
            {formatCompactVolume(activeCandle.volume)}
          </strong>
        </span>
      </div>
      <span className={`font-semibold ${isUp ? 'text-gain-text' : 'text-loss-text'}`}>
        {barDiff >= 0 ? '+' : ''}
        {barDiff.toFixed(2)} ({barDiff >= 0 ? '+' : ''}
        {barPct.toFixed(2)}%)
      </span>
    </div>
  );
}

function ChartCanvasView({ isLoading, isEmpty, symbol, range, height, containerRef }) {
  if (isEmpty && !isLoading) {
    return (
      <div
        style={{ minHeight: height }}
        className="flex flex-col items-center justify-center px-6 text-center text-xs text-content-muted"
      >
        <BarChart2 className="h-7 w-7 text-content-muted mb-2" aria-hidden="true" />
        <p className="font-semibold text-content-primary">No price history for {symbol}</p>
        <p className="mt-1">Try another timeframe or check back after the next market session.</p>
      </div>
    );
  }

  return (
    <div className="relative w-full p-2" style={{ minHeight: height }}>
      {isLoading ? (
        <div
          role="status"
          aria-label={`Loading ${range} chart for ${symbol}`}
          className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-b-xl bg-app-surface-glass backdrop-blur-sm text-xs text-content-muted"
        >
          <BarChart2 className="h-6 w-6 animate-pulse text-brand mb-2" aria-hidden="true" />
          <span>Loading price history...</span>
        </div>
      ) : null}

      <div
        ref={containerRef}
        role="img"
        style={{ height }}
        className="w-full"
        aria-label={`Interactive candlestick and volume chart for ${symbol}`}
      />
    </div>
  );
}

export function TradingViewChart({
  symbol,
  candles = [],
  range = '1D',
  onRangeChange,
  isLoading = false,
  source = 'SIMULATED',
  asOf = null,
  height = 380,
  className = '',
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const [chartType, setChartType] = useState('candlestick');
  const [indicators, setIndicators] = useState({ volume: true, sma20: true, ema50: false });
  const [themeRevision, setThemeRevision] = useState(0);
  const [hoverCandle, setHoverCandle] = useState(null);
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);

  const formattedCandles = useMemo(() => formatCandlesForChart(candles), [candles]);
  const candleByTimeMap = useMemo(() => {
    const map = new Map();
    for (const c of formattedCandles) {
      map.set(c.time, c);
    }
    return map;
  }, [formattedCandles]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
      return undefined;
    }
    const observer = new MutationObserver(() => {
      setThemeRevision((prev) => prev + 1);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || formattedCandles.length === 0) return undefined;

    let chart;
    try {
      const themeColors = readCssThemeVariables();
      if (!themeColors.card || !themeColors.border) {
        return undefined;
      }
      chart = createChart(el, {
        width: el.clientWidth || 640,
        height,
        ...getChartThemeOptions(themeColors, range),
      });
      chartRef.current = chart;

      const mainSeries = setupSeries(chart, chartType, formattedCandles, indicators, themeColors);
      chart.timeScale().fitContent();

      chart.subscribeCrosshairMove((param) => {
        if (!param || !param.time) {
          setHoverCandle(null);
          return;
        }
        const matched = candleByTimeMap.get(param.time);
        if (matched) {
          setHoverCandle(matched);
          return;
        }
        const seriesPoint = param.seriesData?.get(mainSeries);
        if (seriesPoint) {
          setHoverCandle(seriesPoint);
        }
      });

      const handleResize = () => {
        if (chartRef.current && el && el.clientWidth > 0) {
          chartRef.current.applyOptions({ width: el.clientWidth });
        }
      };

      const resizeObserver =
        typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
      resizeObserver?.observe(el);

      return () => {
        resizeObserver?.disconnect();
        chart.remove();
        chartRef.current = null;
      };
    } catch {
      return undefined;
    }
  }, [formattedCandles, candleByTimeMap, chartType, range, indicators, themeRevision, height]);

  function toggleIndicator(key) {
    setIndicators((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const latestCandle = formattedCandles[formattedCandles.length - 1] || null;
  const activeCandle = hoverCandle || latestCandle;

  return (
    <div className={`liquid-glass overflow-hidden rounded-xl ${className}`}>
      <ChartToolbar
        chartType={chartType}
        setChartType={setChartType}
        indicators={indicators}
        onToggleIndicator={toggleIndicator}
        range={range}
        onRangeChange={onRangeChange}
        onOpenTableModal={() => setIsTableModalOpen(true)}
        source={source}
        asOf={asOf}
      />

      <OhlcvLegendStrip activeCandle={activeCandle} isHovering={Boolean(hoverCandle)} />

      <ChartCanvasView
        isLoading={isLoading}
        isEmpty={formattedCandles.length === 0}
        symbol={symbol}
        range={range}
        height={height}
        containerRef={containerRef}
      />

      <Modal
        isOpen={isTableModalOpen}
        onClose={() => setIsTableModalOpen(false)}
        title={`${symbol} Price History (${range})`}
        description="Tabular OHLCV history for the selected chart range."
        maxWidth="max-w-3xl"
      >
        <div className="max-h-[60vh] overflow-y-auto">
          <DataTable
            columns={TABLE_COLUMNS}
            data={[...formattedCandles].reverse()}
            keyExtractor={(row) => row.time}
            emptyMessage="No historical price bars available."
          />
        </div>
      </Modal>
    </div>
  );
}

export const CandlestickChart = TradingViewChart;
export default TradingViewChart;
