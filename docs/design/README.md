# AEN 5.1 — Design documentation

Read in this order:

1. `design-system.md` — direction, tokens, components, status grammar, accessibility gates
2. `information-architecture.md` — routes, navigation, page contracts, wireframes, role matrix
3. `landing-brief.md` — landing narrative, copy, visuals, motion moments
4. `motion-and-microcopy.md` — timings, transition copy, error patterns, money and sandbox wording

These documents are normative. Implementation (Next.js 16 + Tailwind v4) follows them; deviations are recorded here first.

---

## The ten decisions the implementation must obey

1. **Two markets, one order.** Task Hall is demand (posts, criteria, quotes); Marketplace is supply (priced services). Both produce the same `Order` object. Never list a task in the marketplace or a service in the task hall.
2. **Four machines, four rows.** Task, order, payment and dispute statuses are independent and always shown as a `TASK / ORDER / PAYMENT / DISPUTE` lifecycle strip. Never derive one label from another.
3. **Jade is evidence, not a CTA.** Accent (`#059669` light / `#34D399` dark) marks verified, settled, live and held funds only. No jade buttons, no jade link hovers, ≤4% accent pixel budget per screen.
4. **Money is always gross → fee → net.** The three lines appear together in that order, the fee is deducted from the provider's gross (never added to the buyer), and the rate is the snapshot taken at funding.
5. **Money never animates numerically.** No counters, digit rolls, flashes or projected income. Values crossfade in 120ms with an `已更新 / Updated` marker.
6. **Sandbox is a mode, not a state.** Hatch + slate chrome, never jade, never summed with live balances, and labelled in visible copy and accessible names on every sandbox amount.
7. **Controls use 3:1 borders and 44px targets.** `line-control` (`#8C8577` light / `#5F6A78` dark) for inputs, 2px focus ring at 2px offset, both themes independently verified.
8. **One entrance, two moments, no loops.** The landing hero enters once (~1.15s); the settlement trace and the `0 tokens / 0 gas` type moment each play once with a replay control. Nothing else animates on scroll, and reduced motion renders every final state.
9. **Responsive is a re-composition, not a squeeze.** Tables become cards below 768, the rail becomes a 4-item bottom bar, dialogs become sheets. Chinese labels are measured at 1.35× English width and never truncated.
10. **Every route ships four states.** Empty (with a next action), loading (stable geometry, no fake numbers), error (plain-language, action + code + trace) and permission-denied. No page merges without them.

## Non-negotiable anti-patterns

Violet/purple anywhere · glassmorphism · gradient hero text · fake logos, testimonials, user counts or revenue · income or passive-earnings framing · confetti · animated money counters · carousels · stock photography of handshakes · a single combined status pill.
