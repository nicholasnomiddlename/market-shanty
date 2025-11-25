# CEX/DEX Cross-Venue Arbitrage - Design Document

## Strategy Overview

**Core Concept:** Exploit price inefficiencies between Solana DEXs and tier-2 CEXs on established meme coins.

**Why This Works:**
- Tier-2 CEXs have slower market makers
- Less arbitrage competition than on-chain
- Split capital allows instant execution both sides
- No withdrawal delays (periodic rebalancing only)

**Key Difference from Pump.fun Strategy:**
- Targets established tokens (BONK, WIF, POPCAT)
- Not competing with MEV bots
- Opportunities may last minutes, not seconds
- More predictable liquidity

## Capital Model

**Split Capital Approach:**
```
Solana Wallet: 10 SOL + token balances
CEX Account: 10 SOL + $1K USDC + token balances

When opportunity exists:
- Buy on cheap venue, sell on expensive venue
- Creates mirror positions
- Rebalance weekly when imbalanced >30%
```

**Why This Works:** Execute both legs immediately, settle to SOL on both sides, no waiting on withdrawals.

## Target Venues

### Tier-2 CEXs (Priority Order)
1. **MEXC** - Good API, lots of meme coins
2. **Gate.io** - Best API, decent liquidity
3. **BitMart** - Weaker liquidity (more inefficiency?)
4. **KuCoin** - Good all-around
5. **HTX** - Lower priority

**Key:** All have public APIs for market data (no auth needed for monitoring).

### Entity Requirement

**Problem:** Don't serve US customers

**Solutions:**
- UK LLP (~$500 setup, $200/year)
- Estonia OÜ (~$1K setup, $500/year)
- Seychelles IBC (~$1-2K setup)

**Decision:** Monitor for 2 weeks first. Only set up entity if opportunities are real.

## Monitoring System

### Phase 1: Detection (Weeks 1-2)

**Goal:** Prove opportunities exist before spending money on entity.

**What to Monitor:**
- Track 5-10 established Solana meme coins
- Poll prices every 5 seconds from all venues
- Compare Raydium vs each CEX
- Log when spread >2%

**Data to Collect:**
- Opportunity frequency (per day/week)
- Average spread size
- Duration opportunities last
- Liquidity on both sides
- Which CEX is most inefficient

**Success Criteria:**
- 3+ opportunities per week
- Spreads >2% after fees
- Opportunities last >2 minutes (enough time to execute)

### Phase 2: Paper Trading (Weeks 3-4)

**If Phase 1 shows promise:**
- Simulate executing both legs
- Calculate actual profit after fees
- Test execution speed
- Validate liquidity assumptions

### Phase 3: Live Trading (Week 5+)

**If Phase 2 validates:**
- Set up foreign entity
- Open CEX accounts
- Start with $100 position sizes
- Scale based on results

## Key Metrics to Track

**During Monitoring:**
- Opportunities per day
- Average spread
- Opportunity duration
- Best/worst performing CEX
- Best/worst performing token

**Success Thresholds:**
- >3 opportunities/week
- >2% average spread
- >60% would be profitable after fees

## Integration with Existing System

**Extend Current Monitoring:**
- Add CEX price feeds alongside DEX feeds
- Use same filtering logic
- Store in same database schema
- Alert on cross-venue opportunities

**Data Sources:**
- Existing: Raydium, Jupiter, Pump.fun
- New: MEXC, Gate.io, BitMart APIs

**Minimal Changes:** Just add new price sources, comparison logic runs the same.

## Risk Considerations

**New Risks:**
- CEX account freeze/KYC issues
- Custody risk (funds on exchange)
- Entity compliance overhead
- Rebalancing costs (withdrawal fees)

**Mitigations:**
- Start with smallest viable CEX deposits
- Monitor account health daily
- Keep entity paperwork clean
- Rebalance only when necessary (>30% drift)

## Decision Tree

```
Week 1-2: Monitor opportunities
├─ <3 opps/week → Stop, not viable
└─ >3 opps/week → Continue

Week 3-4: Paper trade
├─ <60% profitable → Stop, execution issues
└─ >60% profitable → Continue

Week 5: Set up entity + accounts
├─ Cost >$2K → Reconsider scale needed
└─ Cost <$2K → Proceed

Week 6+: Live trade micro positions
├─ Profitable → Scale gradually
└─ Unprofitable → Analyze and iterate
```

## Next Steps

1. Build CEX API connectors (read-only)
2. Extend monitoring to compare CEX vs DEX prices
3. Run for 2 weeks, collect data
4. Review results, decide if worth entity setup
5. Only proceed if data shows clear opportunity

**Key:** Don't spend $1K+ on entity until you have proof this works.

---

**Document Version**: 1.0  
**Last Updated**: November 2024  
**Related**: 06-delta-neutral-strategy.md
