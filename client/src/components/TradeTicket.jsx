import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useDispatch, useSelector } from 'react-redux';
import { z } from 'zod';
import { AlertCircle, Clock, ShieldCheck, Zap } from 'lucide-react';
import { useEstimateOrderMutation, usePlaceOrderMutation } from '../app/api.js';
import { addToast } from '../features/ui/toastSlice.js';
import { extractErrorMessage, formatMoneyDisplay } from '../lib/formatters.js';
import { ConfirmModal } from './ConfirmModal.jsx';
import { PriceBadge } from './PriceBadge.jsx';
import { Badge } from './ui/Badge.jsx';

const LIMIT_PRICE_RE = /^(?:\d+|\d+\.\d{1,4})$/;

const tradeFormSchema = z
  .object({
    side: z.enum(['BUY', 'SELL']),
    type: z.enum(['MARKET', 'LIMIT', 'STOP_LOSS']),
    quantity: z.coerce
      .number({ invalid_type_error: 'Enter a whole share quantity' })
      .int('Must be a whole integer')
      .min(1, 'Minimum 1 share')
      .max(1_000_000, 'Maximum 1,000,000 shares'),
    limitPrice: z.string().trim().optional(),
    stopPrice: z.string().trim().optional(),
    timeInForce: z.enum(['DAY', 'GTC']).default('DAY'),
  })
  .superRefine((data, ctx) => {
    const invalidLimit =
      !data.limitPrice || !LIMIT_PRICE_RE.test(data.limitPrice) || Number(data.limitPrice) <= 0;
    if (data.type === 'LIMIT' && invalidLimit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['limitPrice'],
        message: 'Enter a positive limit price (up to 4 decimals)',
      });
    }
  });

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tx-order-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function EstimateSummaryBox({ estimate, estLoading, side }) {
  const availabilityLabel = side === 'BUY' ? 'Buying Power' : 'Shares Available';
  const availabilityVal =
    side === 'BUY'
      ? estimate?.availableCash !== undefined
        ? formatMoneyDisplay(estimate.availableCash, 2)
        : '—'
      : (estimate?.availableShares ?? '—');

  return (
    <div className="space-y-2 rounded-xl liquid-glass-subtle p-3.5 text-xs tabular-nums">
      <div className="flex justify-between items-center">
        <span className="text-content-secondary">Estimated Price</span>
        <span className="font-semibold text-content-primary">
          {estLoading ? 'Calculating...' : formatMoneyDisplay(estimate?.estimatedPrice, 4)}
        </span>
      </div>
      <div className="flex justify-between items-center">
        <span className="text-content-secondary">
          {side === 'BUY' ? 'Estimated Cost' : 'Estimated Proceeds'}
        </span>
        <span className="text-sm font-bold text-content-primary">
          {formatMoneyDisplay(estimate?.estimatedTotal, 2)}
        </span>
      </div>
      <div className="flex justify-between items-center">
        <span className="text-content-secondary">{availabilityLabel}</span>
        <span className="font-medium text-content-secondary">{availabilityVal}</span>
      </div>
      <div className="flex justify-between items-center border-t border-border-subtle pt-2 text-[11px] text-content-muted">
        <span>Estimated Fee</span>
        <span className="font-semibold text-gain-text">$0.00</span>
      </div>
      {estimate?.reason ? (
        <div
          role="alert"
          className="flex items-start gap-1.5 rounded-lg border border-warn-border bg-warn-surface p-2 text-[11px] font-medium text-warn-text"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{estimate.reason}</span>
        </div>
      ) : null}
    </div>
  );
}

function resolveConfirmSnapshot(quote, estimate, isAfterHoursSim) {
  const forceSim = Boolean(isAfterHoursSim || estimate?.simulationMode);
  return {
    forceSim,
    snapSource: forceSim
      ? 'SIMULATED'
      : quote?.source || estimate?.priceSnapshot?.source || 'SIMULATED',
    snapAsOf: quote?.asOf || estimate?.priceSnapshot?.asOf,
    isStale: Boolean(quote?.isStale),
  };
}

function formatConfirmExecution(order, forceSim) {
  if (order.type !== 'MARKET') {
    return `Limit @ ${formatMoneyDisplay(order.limitPrice, 2)}`;
  }
  return forceSim ? 'Market (Simulated After-Hours Fill)' : 'Market (Immediate Simulated Fill)';
}

function OrderConfirmDetails({ pendingOrder, quote, estimate, isAfterHoursSim }) {
  const order = pendingOrder || {};
  const { forceSim, snapSource, snapAsOf, isStale } = resolveConfirmSnapshot(
    quote,
    estimate,
    isAfterHoursSim,
  );

  return (
    <div className="space-y-3 text-xs text-content-secondary">
      <p className="text-content-primary">
        Review your simulated{' '}
        <strong className="font-bold text-content-primary">
          {order.type} {order.side}
        </strong>{' '}
        order for{' '}
        <strong className="font-bold text-content-primary tabular-nums">
          {order.quantity} {order.symbol}
        </strong>
        .
      </p>

      <div className="space-y-2 rounded-xl liquid-glass-subtle p-3.5 tabular-nums">
        <div className="flex items-center justify-between gap-2">
          <span className="text-content-secondary">Price Source</span>
          <PriceBadge source={snapSource} asOf={snapAsOf} isStale={isStale} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-content-secondary">Estimated Total</span>
          <span className="font-display text-sm font-bold text-content-primary">
            {formatMoneyDisplay(estimate?.estimatedTotal, 2)}
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-content-secondary">Execution Type</span>
          <span className="font-medium text-content-primary">
            {formatConfirmExecution(order, forceSim)}
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-content-secondary">Time in Force</span>
          <span className="font-medium text-content-primary">{order.timeInForce}</span>
        </div>
      </div>

      {isStale ? (
        <div className="flex items-start gap-2 rounded-xl border border-loss-border bg-loss-surface p-2.5 text-loss-text">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>Quote is marked STALE; market orders reject until fresh data arrives.</span>
        </div>
      ) : null}

      <div className="flex items-center gap-1.5 text-[11px] text-content-muted">
        <ShieldCheck className="h-3.5 w-3.5 text-gain-text shrink-0" aria-hidden="true" />
        <span>Paper trading simulator — no real money or exchange order routing.</span>
      </div>
    </div>
  );
}

function OrderInputsSection({ type, register, errors, setValue, currentQty, side, estimate }) {
  const quickQuantities = [1, 5, 10, 50, 100];

  function handleMaxQuantity() {
    if (side === 'BUY') {
      const availCash = Number(estimate?.availableCash || 0);
      const refPrice = Number(estimate?.estimatedPrice || 1);
      if (availCash > 0 && refPrice > 0) {
        const maxShares = Math.max(1, Math.floor(availCash / refPrice));
        setValue('quantity', maxShares, { shouldValidate: true });
      }
    } else {
      const availShares = Number(estimate?.availableShares || 0);
      if (availShares > 0) {
        setValue('quantity', availShares, { shouldValidate: true });
      }
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="order-type"
            className="mb-1 block text-xs font-medium text-content-secondary"
          >
            Order Type
          </label>
          <select
            id="order-type"
            {...register('type')}
            className="w-full rounded-xl liquid-glass-subtle px-3 py-2 text-sm text-content-primary transition-colors focus:border-brand focus:outline-none"
          >
            <option value="MARKET">Market</option>
            <option value="LIMIT">Limit</option>
            <option value="STOP_LOSS">Stop-Loss (Preview)</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="order-tif"
            className="mb-1 block text-xs font-medium text-content-secondary"
          >
            Time in Force
          </label>
          <select
            id="order-tif"
            {...register('timeInForce')}
            className="w-full rounded-xl liquid-glass-subtle px-3 py-2 text-sm text-content-primary transition-colors focus:border-brand focus:outline-none"
          >
            <option value="DAY">DAY</option>
            <option value="GTC">GTC</option>
          </select>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="order-qty" className="block text-xs font-medium text-content-secondary">
            Quantity (Whole Shares)
          </label>
          <button
            type="button"
            onClick={handleMaxQuantity}
            className="text-[11px] font-semibold text-brand hover:underline"
          >
            Max {side === 'BUY' ? 'Afford' : 'Shares'}
          </button>
        </div>
        <input
          id="order-qty"
          type="number"
          min="1"
          step="1"
          {...register('quantity')}
          className="w-full rounded-xl liquid-glass-subtle px-3 py-2 text-sm font-semibold text-content-primary tabular-nums transition-colors focus:border-brand focus:outline-none"
        />
        {errors.quantity ? (
          <p role="alert" className="mt-1 text-xs text-loss-text">
            {errors.quantity.message}
          </p>
        ) : null}

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {quickQuantities.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setValue('quantity', q, { shouldValidate: true })}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold tabular-nums transition-all ${
                Number(currentQty) === q
                  ? 'border border-brand-border bg-brand-surface text-brand shadow-violet'
                  : 'liquid-glass-subtle text-content-secondary hover:text-content-primary'
              }`}
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {type === 'LIMIT' ? (
        <div>
          <label
            htmlFor="order-limit-price"
            className="mb-1 block text-xs font-medium text-content-secondary"
          >
            Limit Price (USD)
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-muted text-sm font-medium">
              $
            </span>
            <input
              id="order-limit-price"
              type="text"
              inputMode="decimal"
              placeholder="190.00"
              {...register('limitPrice')}
              className="w-full rounded-xl liquid-glass-subtle pl-7 pr-3 py-2 text-sm font-semibold text-content-primary tabular-nums transition-colors focus:border-brand focus:outline-none"
            />
          </div>
          {errors.limitPrice ? (
            <p role="alert" className="mt-1 text-xs text-loss-text">
              {errors.limitPrice.message}
            </p>
          ) : null}
        </div>
      ) : null}

      {type === 'STOP_LOSS' ? (
        <div className="space-y-2.5">
          <div>
            <label
              htmlFor="order-stop-price"
              className="mb-1 block text-xs font-medium text-content-secondary"
            >
              Stop Trigger Price (USD)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-muted text-sm font-medium">
                $
              </span>
              <input
                id="order-stop-price"
                type="text"
                inputMode="decimal"
                placeholder="185.00"
                {...register('stopPrice')}
                className="w-full rounded-xl liquid-glass-subtle pl-7 pr-3 py-2 text-sm font-semibold text-content-primary tabular-nums transition-colors focus:border-brand focus:outline-none"
              />
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-xl border border-warn-border bg-warn-surface p-2.5 text-[11px] text-warn-text">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Simulator Notice: Live paper-trading execution currently supports Market and Limit
              orders. Switch to Market or Limit to place this order.
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function useAutoOrderEstimate({ symbol, side, type, quantity, limitPrice, triggerEstimate }) {
  useEffect(() => {
    const qtyNum = Number(quantity);
    const validQty = Boolean(symbol) && Number.isInteger(qtyNum) && qtyNum >= 1;
    const supportedType = type === 'MARKET' || type === 'LIMIT';
    const validLimit = type !== 'LIMIT' || Number(limitPrice) > 0;
    if (!validQty || !supportedType || !validLimit) return undefined;

    const timer = setTimeout(() => {
      triggerEstimate({
        symbol,
        side,
        type,
        quantity: qtyNum,
        ...(type === 'LIMIT' ? { limitPrice } : {}),
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [symbol, side, type, quantity, limitPrice, triggerEstimate]);
}

function getSubmitButtonText({ isSubmitting, type, side }) {
  if (isSubmitting) return 'Submitting...';
  if (type === 'STOP_LOSS') return 'Select Market or Limit to Submit';
  return `Review ${side} Order`;
}

function useOrderFormPropsSync({ initialSide, presetLimitPrice, setValue }) {
  useEffect(() => {
    setValue('side', initialSide === 'SELL' ? 'SELL' : 'BUY');
  }, [initialSide, setValue]);

  useEffect(() => {
    if (!presetLimitPrice) return;
    setValue('type', 'LIMIT');
    setValue('limitPrice', String(presetLimitPrice));
  }, [presetLimitPrice, setValue]);
}

function buildPendingOrder(symbol, values) {
  return {
    symbol,
    side: values.side,
    type: values.type,
    quantity: values.quantity,
    timeInForce: values.timeInForce,
    ...(values.type === 'LIMIT' ? { limitPrice: values.limitPrice } : {}),
  };
}

function OrderSideTabs({ side, onChangeSide }) {
  return (
    <div
      role="tablist"
      aria-label="Order side"
      className="grid grid-cols-2 gap-1.5 rounded-full liquid-glass-subtle p-1"
    >
      {['BUY', 'SELL'].map((s) => {
        const active = side === s;
        const activeStyle =
          s === 'BUY'
            ? 'royal-btn-primary glass-sheen bg-brand text-white font-bold shadow-sm'
            : 'royal-btn-danger-pill glass-sheen bg-loss text-white font-bold shadow-sm';
        return (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChangeSide(s)}
            className={`rounded-full py-2 text-xs font-semibold uppercase tracking-wider transition-all select-none ${
              active
                ? activeStyle
                : 'text-content-secondary hover:text-content-primary hover:bg-[var(--glass-bg-hover)]'
            }`}
          >
            {s}
          </button>
        );
      })}
    </div>
  );
}

function TradeTicketHeader({ symbol, quote }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2 border-b border-border-subtle pb-3">
      <div className="flex items-center gap-2">
        <Zap className="h-4 w-4 text-brand" aria-hidden="true" />
        <h3 className="text-sm font-bold text-content-primary">Trade {symbol}</h3>
      </div>
      {quote ? (
        <PriceBadge source={quote.source} asOf={quote.asOf} isStale={quote.isStale} compact />
      ) : null}
    </div>
  );
}

function TradeConfirmModal({
  isOpen,
  pendingOrder,
  isSubmitting,
  quote,
  estimate,
  isAfterHoursSim,
  onCancel,
  onConfirm,
}) {
  const orderSide = pendingOrder?.side || '';
  return (
    <ConfirmModal
      isOpen={isOpen}
      title={`Confirm Simulated ${orderSide} Order`}
      confirmLabel={`Submit ${orderSide}`}
      confirmVariant={orderSide === 'SELL' ? 'danger' : 'primary'}
      isBusy={isSubmitting}
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      <OrderConfirmDetails
        pendingOrder={pendingOrder}
        quote={quote}
        estimate={estimate}
        isAfterHoursSim={isAfterHoursSim}
      />
    </ConfirmModal>
  );
}

function MarketClosedNotice({ type, isMarketOpen, afterHoursSimActive }) {
  if (type !== 'MARKET' || isMarketOpen !== false) return null;
  if (afterHoursSimActive) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-sim-border bg-sim-surface p-2.5 text-[11px] text-sim-text">
        <Badge variant="purple" size="xs" className="shrink-0 mt-0.5">
          SIMULATED
        </Badge>
        <span>
          US market is closed. Paper Trading Simulation Mode is active — market orders execute using
          simulated mock prices and are labeled SIMULATED.
        </span>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2 rounded-xl border border-warn-border bg-warn-surface p-2.5 text-[11px] text-warn-text">
      <Clock className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
      <span>
        Market is currently closed. Enable Paper Trading Simulation Mode or switch to a Limit order
        to queue for the next session.
      </span>
    </div>
  );
}

function buildTradeDefaults(initialSide, preferredOrderType) {
  return {
    side: initialSide === 'SELL' ? 'SELL' : 'BUY',
    type: preferredOrderType === 'LIMIT' ? 'LIMIT' : 'MARKET',
    quantity: 1,
    limitPrice: '',
    stopPrice: '',
    timeInForce: 'DAY',
  };
}

function getOrderButtonClass(side) {
  return side === 'BUY'
    ? 'royal-btn-primary bg-brand text-white shadow-sm'
    : 'royal-btn-danger-pill bg-loss hover:opacity-95 text-white shadow-sm';
}

export function TradeTicket({
  symbol,
  quote,
  initialSide = 'BUY',
  presetLimitPrice = '',
  isMarketOpen = null,
  simulationMode = false,
  isTradable = true,
  onOrderPlaced,
  className = '',
}) {
  const dispatch = useDispatch();
  const preferredOrderType = useSelector((state) => state.auth.user?.preferences?.defaultOrderType);
  const allowAfterHoursPref = useSelector(
    (state) => state.auth.user?.preferences?.afterHoursSimulation !== false,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const isSubmittingOrderRef = useRef(false);

  const [triggerEstimate, { data: estData, isLoading: estLoading }] = useEstimateOrderMutation();
  const [placeOrder, { isLoading: isSubmitting }] = usePlaceOrderMutation();

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(tradeFormSchema),
    defaultValues: buildTradeDefaults(initialSide, preferredOrderType),
  });

  const side = watch('side');
  const type = watch('type');
  const quantity = watch('quantity');
  const limitPrice = watch('limitPrice');

  useOrderFormPropsSync({ initialSide, presetLimitPrice, setValue });
  useAutoOrderEstimate({ symbol, side, type, quantity, limitPrice, triggerEstimate });

  const estimate = estData?.data?.estimate || null;
  const afterHoursSimActive =
    isMarketOpen === false && Boolean(simulationMode) && allowAfterHoursPref;

  function onPrepareSubmit(values) {
    if (isSubmitting || isSubmittingOrderRef.current) return;
    setPendingOrder(buildPendingOrder(symbol, values));
    setIdempotencyKey(generateIdempotencyKey());
    setConfirmOpen(true);
  }

  async function onConfirmOrder() {
    if (!pendingOrder || isSubmitting || isSubmittingOrderRef.current) return;
    isSubmittingOrderRef.current = true;
    try {
      const res = await placeOrder({ body: pendingOrder, idempotencyKey }).unwrap();
      const order = res?.data?.order;
      const isSimAfter = order?.executionSession === 'SIMULATED_AFTER_HOURS';
      setConfirmOpen(false);
      dispatch(
        addToast({
          type: 'success',
          title: `${order.side} ${order.symbol} (${order.status})`,
          message: isSimAfter
            ? `Simulated after-hours order for ${order.quantity} shares recorded (SIMULATED).`
            : `Order for ${order.quantity} shares recorded.`,
        }),
      );
      reset({ side, type, quantity: 1, limitPrice: '', timeInForce: 'DAY' });
      onOrderPlaced?.(order);
    } catch (err) {
      setConfirmOpen(false);
      dispatch(
        addToast({
          type: 'error',
          title: 'Order rejected',
          message: extractErrorMessage(err, 'Order could not be placed.'),
        }),
      );
    } finally {
      isSubmittingOrderRef.current = false;
    }
  }

  const submitButtonClass = getOrderButtonClass(side);

  return (
    <section
      aria-label={`Trade ticket for ${symbol}`}
      className={`liquid-glass rounded-card p-4 sm:p-5 ${className}`}
    >
      <TradeTicketHeader symbol={symbol} quote={quote} />

      {!isTradable ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-xl border border-loss-border bg-loss-surface p-3 text-xs text-loss-text"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>Trading for {symbol} is currently halted by an administrator.</span>
        </div>
      ) : null}

      <form noValidate onSubmit={handleSubmit(onPrepareSubmit)} className="space-y-4">
        <OrderSideTabs side={side} onChangeSide={(s) => setValue('side', s)} />

        <OrderInputsSection
          type={type}
          register={register}
          errors={errors}
          setValue={setValue}
          currentQty={quantity}
          side={side}
          estimate={estimate}
        />

        <MarketClosedNotice
          type={type}
          isMarketOpen={isMarketOpen}
          afterHoursSimActive={afterHoursSimActive}
        />

        <EstimateSummaryBox estimate={estimate} estLoading={estLoading} side={side} />

        <button
          type="submit"
          disabled={isSubmitting || type === 'STOP_LOSS' || !isTradable}
          className={`w-full rounded-full py-2.5 text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50 select-none ${submitButtonClass}`}
        >
          {getSubmitButtonText({ isSubmitting, type, side })}
        </button>
      </form>

      <TradeConfirmModal
        isOpen={confirmOpen}
        pendingOrder={pendingOrder}
        isSubmitting={isSubmitting}
        quote={quote}
        estimate={estimate}
        isAfterHoursSim={afterHoursSimActive}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={onConfirmOrder}
      />
    </section>
  );
}
