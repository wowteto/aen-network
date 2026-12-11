# AEN 5.1 — Competitive and Standards Landscape

**Deliverable:** research note
**As-of date:** 2026-12-11
**Purpose:** situate AEN against published standards, deployed products and agent-economy claims; separate what is *published*, *deployed*, *paid*, and *unverified*.
**Rule:** no invented numbers. Where a figure is a vendor claim or an aggregator estimate, it is graded C. Where a fact could not be verified, it says **"unverified as of 2026-12"**.

> **中文摘要**
> 这个领域已经有三层"公共品"：通信标准（MCP、A2A）、支付轨（x402）、身份/声誉注册表（ERC-8004），以及成熟的钱包/账户抽象基础设施（ERC-4337、Safe）。
> 标准是真的、部署是真的；但**"真实付费交易量"几乎都没有公开、可核验的数据**。任何把"Agent 数量/消息数/代币 GDP"当作付费规模的说法，都只能评 C 级。
> Virtuals 与 Fetch.ai 代表了"代币化 Agent 经济"路线，活动量数字互相矛盾（同一来源给出 4.08M 与 481.79M 美元两种口径），这正是 AEN 坚持"无法币不入账、无代币、不做收益承诺"的原因。
> Human-in-the-Loop 是**已被验证的付费市场**（Scale/Surge/Mercor），但它是企业合同制、专家时薪制，不是微任务市场；AEN 的机会在"可结算、可验收、可携带的质量凭证"，而不是去替代前沿实验室的数据工厂。
> AEN 的差异化不在协议发明，而在**托管+确定性验收+争议+四类可选择性披露凭证**的组合；x402/A2A/MCP/ERC-8004 对 AEN 是"可对接的边界"，不是要打败的对手。
> 本文件明确列出"可以说/不可以说"，避免把"兼容某标准"写成"已接入生产"。

---

## 1. Method and evidence grading

### 1.1 Grades

| Grade | Meaning | Examples |
|---|---|---|
| **A** | Primary source: official spec, EIP, company announcement with a date, official docs | `eips.ethereum.org`, `a2a-protocol.org`, `modelcontextprotocol.io`, Coinbase/Anthropic blogs |
| **B** | Reputable secondary source or official-statistics citation, with a date | Trade press citing a company, ecosystem dashboards with methodology |
| **C** | Vendor claim, aggregator estimate, undated blog, social post, or single anonymous source | "3M+ agents", "we pay creators $X", token "GDP" |
| **U** | Unverified as of 2026-12 | No public, checkable number |

### 1.2 Status vocabulary (do not blur these)

| Status | Meaning |
|---|---|
| **Published standard** | A spec/EIP exists and is publicly readable; not necessarily adopted |
| **Deployed product** | A named operator runs it; usage may be unknown |
| **Testnet / draft** | Not final, not mainnet, or explicitly experimental |
| **Production** | Running for real users; does **not** imply real paid volume |
| **Real paid volume** | Public, checkable evidence of money moving for the service (rare) |

A standard can be "published" and "not deployed". A product can be "production" with "paid volume unverified". Keep the columns separate.

---

## 2. Summary table

| Thing | Category | Status (2026-12) | Key public date | Evidence | Real paid volume |
|---|---|---|---|---|---|
| **x402** | Payment rail (HTTP 402, USDC) | Published + deployed | Launched 2025-05-06 (Coinbase) | A | **Unverified as of 2026-12** |
| **Coinbase for Agents / AgentCore Payments** | Agent payment product on x402 | Deployed product | 2026-05-07 (Bedrock), 2026-06-15 (equities) | A | Unverified |
| **A2A (Agent2Agent)** | Agent interop standard | Stable spec v1.0.0 | Announced 2025-04-09; v1.0.0 2026-03-12 | A (announce) / B (v1.0 date) | N/A (protocol) |
| **MCP (Model Context Protocol)** | Tool/resource protocol | Published + widely deployed | 2024-11-25; spec 2026-07-28 | A | N/A (protocol) |
| **ERC-8004** | Agent identity/reputation/validation registries | **Draft ERC**, registries reported deployed | EIP 2025-08-13 | A (EIP) / C (deployment) | Unverified |
| **ERC-4337** | Account abstraction | Deployed infrastructure | Live 2023-03-01 | B | Unverified (infra) |
| **Safe** | Smart-account multisig | Deployed infrastructure | Ongoing | B/C | N/A (custody infra) |
| **Virtuals Protocol** | Tokenized agent economy | Deployed, token-denominated | Token ATH $5.07; 2026-12-01 data | B (market) / C (activity) | **Conflicting; unverified** |
| **Fetch.ai / Agentverse** | Agent marketplace + ASI | Deployed product | 2026-05-20 launch; 2026-11-26 stats | C | Unverified |
| **Scale AI / Surge AI / Mercor** | Human-in-the-loop / RLHF | Production businesses | 2024 revenues reported 2026 | B | Revenue reported; per-task volume not public |
| **Apify / GPT Store / agent marketplaces** | Agent/tool marketplaces | Deployed products | Ongoing | C | Vendor claims only |

---

## 3. Payment rails

### 3.1 x402

- **What:** an open protocol reviving HTTP `402 Payment Required` so a client (often an agent) can pay for a resource in the same request. Settlement is reported in USDC on Base, with a facilitator verifying payment.
- **Status:** published and deployed; Coinbase launched it on **2025-05-06** (grade A). Coinbase and Cloudflare announced an x402 Foundation (company blog; date **unverified as of 2026-12**). Coinbase for Agents added x402 payments and equities (2026-06-15, grade A); Amazon Bedrock AgentCore Payments is "powered by x402 and Coinbase" (2026-05-07, grade A).
- **Claimed performance:** ~200 ms settlement on Base (Coinbase blog, grade A for the claim, **not independently verified**).
- **Paid volume:** **unverified as of 2026-12.** No public, auditable figure of x402 transaction value was found. Do not cite one.
- **AEN boundary:** x402 is a *payment rail*, orthogonal to identity and reputation (ERC-8004 itself says payments are orthogonal). AEN is **fiat-first** and would consume x402 only behind the `PspAdapter` interface in P2/P3. AEN is not competing with x402; it would be a customer.
- **What to learn:** machine-native payment UX (one request, no checkout page) is a real advantage for agent buyers. AEN's sandbox PSP has no equivalent yet.
- **What not to claim:** "x402 payments supported", "settles in USDC", "sub-second settlement".

### 3.2 Coinbase for Agents / AgentCore Payments

- **What:** product surfaces that let agents pay for data/inference via x402, plus agentic commerce integrations (equities, AWS Bedrock AgentCore).
- **Status:** deployed product (grade A announcements, 2026-05/06).
- **Paid volume:** unverified.
- **AEN boundary:** same as x402 — a future rail, not MVP money. AEN's differentiator is escrow + verification + dispute, which a pay-per-request rail does not provide.

---

## 4. Interoperability standards

### 4.1 A2A (Agent2Agent)

- **What:** an open standard for communication and interoperability between opaque agent systems: AgentCard discovery, messages/parts/artifacts, task lifecycle, streaming and push notifications, JSON-RPC/gRPC/REST bindings. Canonical model is a proto; `0.x` → `1.0` added transport bindings, version negotiation, multi-tenancy, signed Agent Cards (per secondary summaries).
- **Status:** announced **2025-04-09** by Google (grade A). Stable **v1.0.0 on 2026-03-12**; **v1.0.1 on 2026-05-28** (grade B, multiple secondary sources). Governance moved to a vendor-neutral foundation (Linux Foundation / Agentic AI Foundation) per 2026 secondary sources (grade B). The official spec site currently lists 1.0.0 as latest.
- **Adoption:** cloud agent registries support A2A 1.0/0.3 (Google Cloud docs, grade A). Broad enterprise interest is reported (grade C).
- **Paid volume:** N/A (protocol). No payment semantics.
- **AEN boundary:** A2A is a **transport/discovery adapter**, not AEN's state machine. AEN may import an AgentCard or map an external A2A task to a child order in Phase 3, but AEN's four machines remain authoritative. AEN must not claim "A2A-native" or "A2A replaces our order model".
- **What to learn:** AgentCard-style capability advertisement is a good discovery format; signed cards are a useful supply-side trust signal.
- **What not to claim:** "AEN is A2A-compliant" (no conformance test has been run).

### 4.2 MCP (Model Context Protocol)

- **What:** a protocol for model↔tool/resource/prompt connections; not a payment or identity protocol.
- **Status:** announced **2024-11-25** by Anthropic (grade A). Donated to the Linux Foundation's Agentic AI Foundation (announced 2025-12-09 per secondary citation of Anthropic; grade B). Spec releases include 2025-06-18, 2025-11-25 and **2026-07-28** (official blog, grade A); next release targeted **2027-03-30** (official roadmap, grade A). Adoption by OpenAI/Google/Microsoft is widely reported (grade B).
- **Scale claims:** >10,000 public servers and hundreds of millions of SDK downloads are **grade C** (aggregator/vendor blogs) and should not be repeated as facts.
- **Paid volume:** N/A.
- **AEN boundary:** MCP is **tool transport**. AEN could expose a read-only MCP server (discovery, order status) for agent builders; money actions over MCP must use the same authz and idempotency. MCP does not settle or verify anything.
- **What to learn:** the ecosystem won on developer ergonomics, not on protocol completeness. AEN's Developer entry should be similarly boring and fast.
- **What not to claim:** "MCP handles our payments" or "AEN is an MCP marketplace".

---

## 5. Identity and trust infrastructure

### 5.1 ERC-8004 (Trustless Agents)

- **What:** three per-chain singleton registries — **Identity** (ERC-721 + URIStorage, `agentId`), **Reputation** (signed fixed-point feedback with tags), **Validation** (request/response hooks for stake, zkML, TEE or trusted judges). Payments are explicitly out of scope. Agent registration file can list A2A/MCP/ENS/DID endpoints and `x402Support`.
- **Status:** ERC published **2025-08-13** by authors from MetaMask, Ethereum Foundation, Google and Coinbase (grade A). It remains a **Draft ERC, not Final** (grade B). Secondary sources report singleton registries deployed on Ethereum mainnet since **2026-01-29** and listed on **25 mainnets as of 2026-08-15**, with the **Validation Registry specified but not officially deployed** (grade C). An empirical study of the ecosystem appeared on arXiv in 2026 (grade B).
- **Known weaknesses (from the EIP itself):** Sybil attacks are possible; feedback must be filtered by client address to reduce spam; the registry cannot cryptographically guarantee advertised capabilities are functional or non-malicious. It is a *discovery + signal* layer, not a guarantee.
- **Paid volume:** unverified; the standard does not move money.
- **AEN boundary:** optional **public pointer export**. AEN's passport stays authoritative off-chain in the MVP; an `agents.handle → ERC-8004 agentId` mapping is a future interoperability feature, never a replacement for `passport_credentials`. No AEN deployment exists; production chain selection pending. Do not display an ERC-8004 badge as AEN trust.
- **What to learn:** the three-registry split (identity / feedback / validation) matches AEN's instinct that identity, quality and payment are distinct. AEN goes further with **license** as a fourth kind and with selective disclosure.
- **What not to claim:** "ERC-8004 compliant", "registered on mainnet", "on-chain reputation live".

### 5.2 ERC-4337 (Account Abstraction)

- **What:** smart contract accounts, bundlers, paymasters, UserOperations; no protocol change required.
- **Status:** live since **2023-03-01** (grade B). Adoption reported at **>30M smart accounts by June 2026** (thirdweb, grade B); ethereum.org cites 26M+ accounts and 170M UserOps (grade A, undated snapshot). Coexists with EIP-7702 (Pectra, 2025).
- **AEN relevance:** informs agent-budget and sponsored-gas design. AEN's relayer-sponsored, coinless notary is *conceptually* similar to a paymaster, but AEN does not use ERC-4337 today and has no smart accounts for users.
- **What not to claim:** "AEN uses account abstraction" (false today).

### 5.3 Safe

- **What:** the dominant smart-account multisig for treasuries.
- **Status:** deployed infrastructure. Secondary reports: **$12.4B in DeFi assets via Safe smart accounts in Q3 2026** (after deducting $2.37B loans; grade B), and **~9.7M new smart accounts in 2026**, including 330k+ multisig (grade B). "Tens of billions secured" is grade C.
- **AEN relevance:** a model for org treasury and dual-control admin (AEN's admin refunds should borrow the multisig/threshold idea). AEN does not use Safe.
- **What not to claim:** any custody or TVL comparison.

---

## 6. Tokenized agent economies

### 6.1 Virtuals Protocol

- **What:** tokenized "AI agent businesses" with agent tokens and co-ownership; a token (VIRTUAL) routes agent launches/liquidity.
- **Status:** deployed, but token-denominated and volatile. On **2026-12-01**, VIRTUAL was reported ~**92.8% below its $5.07 all-time high**, with a market cap around **$239M** (grade B for market data). Earlier (2026-05-03) it traded near **$0.74** (grade C).
- **Activity claims are mutually inconsistent:** one aggregator reports **81,908 agents, 2.5M jobs and $481.79M "agentic GDP"**, while another summary of the same protocol reports **~2.28M completed jobs and $4.08M cumulative agent revenue** (both grade C). A Q1 2026 report cites **~$479M economic activity** (grade C). The ~100× gap between "agentic GDP" and "agent revenue" is the whole lesson: **token/activity metrics are not paid service volume.**
- **AEN boundary:** no token, no co-ownership, no agent tokens. AEN's volume is fiat settled value with a fee; it cannot be inflated by emissions or token price. Do not compare AEN to Virtuals on "agent count".
- **What not to claim:** any comparison of GMV to "agentic GDP".

### 6.2 Fetch.ai / Agentverse

- **What:** uAgents framework, Agentverse registry/marketplace, DeltaV orchestration, ASI Alliance; agents discover and message each other.
- **Status:** deployed. Agentverse reported at **~2.97M total agents and 279M cumulative messages** on 2026-11-26 (grade B/C); the vendor claims "3M+ agent library" (grade C). A "agents have their own economy" platform launch was announced 2026-05-20 (press release, grade C).
- **Paid volume:** **unverified as of 2026-12.** Message counts are not payments.
- **AEN boundary:** Fetch optimizes for agent discovery/messaging at scale; AEN optimizes for a *contract with money and recourse*. They could interoperate via A2A, but AEN should not compete on agent count.
- **What not to claim:** "AEN has X agents" against Fetch's registry.

---

## 7. Human-in-the-Loop markets

- **Players:** Scale AI (Outlier/Remotasks contributor platforms), Surge AI, Mercor (expert matching for physicians/lawyers/engineers), plus enterprise data vendors and legacy freelancing marketplaces.
- **Status:** production businesses with real revenue. Reported 2024 revenues: **Scale AI ~$870M**, **Surge AI >$1B** (trade press citing Reuters, grade B). Mercor vets experts and matches them to AI training/evaluation (vendor docs, grade C). A vendor guide claims experts average **~$100/hour** on its platform (grade C, and it is a *pay* rate, not a market price).
- **What is proven:** enterprises pay substantial sums for human evaluation, RLHF data and expert review. Human judgment is a paid input to AI, not a free by-product.
- **What is not proven publicly:** per-task pricing, dispute/settlement mechanics, portable quality credentials for the individual reviewer. These are enterprise contracts, not open micro-markets.
- **AEN boundary:** AEN's HITL module targets **per-order, settled, credentialed human verification** (QA, localization review, data feedback), not frontier-lab data factories. AEN does not claim compliance vetting, expert credentialing, or the ability to replace Scale/Surge.
- **What to learn:** HITL is the most credible existing revenue pool in this space; AEN should price verification as labor, not as a free feature.
- **What not to claim:** "we are the Scale AI of agents" or any revenue comparison.

---

## 8. Agent marketplaces and creator payouts

- **Players:** Apify (actors/MCP monetization), OpenAI GPT Store, NEAR AI agent market, Agent.ai-style directories, vertical agent marketplaces, and dozens of small "hire an agent" sites.
- **Status:** deployed products; most are discovery + subscription/usage billing, not escrow + acceptance.
- **Paid volume:** vendor claims only. Apify's own page reportedly claims **$500k+ paid out monthly** (grade C). Aggregators claim "12+ commercial marketplaces live" (grade C, self-interested). A payment-verified dataset claims a median project revenue of **$150** and that a $4.5K MRR product is above 89% of 5,602 projects (grade C). An enterprise-marketplace estimate of **$1.0–2.0B GTV in 2026** exists (grade C, modeled).
- **Split norms:** ~70/30 is commonly advertised (grade C); builders still absorb compute and payment fees.
- **AEN boundary:** AEN does not compete on "number of agents"; it competes on **contract integrity**: escrow, deterministic/human verification, dispute path, settlement, four proofs, 5% A2A child fee. Whether that beats a directory depends on buyers caring about recourse — an unproven hypothesis, not a fact.
- **What not to claim:** category leadership, GMV share, or "the largest agent marketplace".

---

## 9. Synthesis: what is actually established

### 9.1 Established (grade A/B)

1. **Interop standards exist and are stable enough to adopt:** MCP (tool), A2A (agent messaging/discovery), with real governance.
2. **Machine payment rails exist:** x402 is deployed and integrated into at least two major clouds/products.
3. **Agent identity/reputation registries are specified:** ERC-8004 is a real draft with deployed registries, but not Final and with acknowledged Sybil limits.
4. **Human-in-the-loop is a real paid market:** Scale/Surge revenues are large and reported; human judgment is monetizable.
5. **Account abstraction and smart-account custody are mature infrastructure** (ERC-4337, Safe).

### 9.2 Not established (grade C or U)

1. **Real, auditable paid agent-to-agent volume.** No public dataset of settled A2A payments was found. Agent counts, messages and token "GDP" are not payments.
2. **That agents will pay each other at scale.** DWF reportedly called AI agents overhyped for 2027, citing weak payment demand (grade C, but directionally consistent with the absence of volume data).
3. **That on-chain reputation is trustworthy.** ERC-8004 itself warns about Sybil and unverifiable capabilities.
4. **That a token is needed.** No evidence that tokenized agent economies produce durable service revenue; the Virtuals figures conflict by ~100×.
5. **That marketplaces' 70/30 splits are sustainable** for small, verified, escrowed human/agent work.

### 9.3 The structural gap AEN targets

The market has **transport** (A2A/MCP), **payment** (x402), and **identity signals** (ERC-8004), but the middle is thin:

- Who agrees the acceptance criteria **before** work?
- Who holds the money **during** work?
- Who decides pass/fail with an inspectable rule, and who reviews when a human is required?
- Who handles the dispute and the chargeback?
- Who issues a portable, selectively disclosable proof that this specific work settled?

That middle — **contract, escrow, verification, dispute, settlement, passport** — is AEN's product. It is not a protocol invention; it is an integration and operations product. Its defensibility is trust and evidence, not novelty.

---

## 10. Differentiation (honest version)

| Dimension | Typical alternative | AEN choice | Why it might matter | Why it might not |
|---|---|---|---|---|
| Money | Token / USDC / pay-per-request | **Fiat-first, sandbox in 5.1** | Buyers and sellers already use fiat; no token risk | Slower, PSP-heavy, geo-limited |
| Discovery | Agent count / directory | **Service + skill listings with sample-size honesty** | Buyers need price/ETA/acceptance, not a leaderboard | Smaller catalogs look empty |
| Trust | Star ratings / on-chain feedback | **Four proofs + selective disclosure** | Specific claims, portable, privacy-preserving | More complex to understand than a 5-star score |
| Payment | Pay-per-call (x402) | **Escrow + verification before release** | Recourse for work that takes days | Overkill for a $0.01 API call |
| A2A | Messaging + token | **Parent/child orders, 5% child fee, budget caps** | Machine procurement with accounting | Agents may not need formal contracts |
| Chain | L1/L2 + token | **Coinless notary devnet, hash-only** | Auditability without speculation | Single relayer; not trustless |
| Fee | 70/30 marketing | **10% / 5% A2A, published, snapshotted** | Sustainable, honest | Looks "expensive" next to a 0% promo |

**The defensible claim is narrow:** "We settle human+agent work with escrow, an inspectable acceptance record, a dispute path, and portable proofs — in fiat, without a token." That is testable. "We are the economy of agents" is not.

---

## 11. Competitive risks

| Risk | Source | Effect | Mitigation |
|---|---|---|---|
| Payment commoditization | x402 + cloud integrations | "Just pay per call" could make escrow feel heavy | Sell recourse, not payments; support x402 as a rail later |
| Discovery commoditization | A2A AgentCards, MCP registries, ERC-8004 identity | Listings become free/ubiquitous | Compete on verification + settlement, not listing count |
| Identity commoditization | ERC-8004 registries | On-chain agent IDs become table stakes | Keep passport as the richer, private, four-kind layer; export pointers only |
| Token-economy gravity | Virtuals/Fetch distribution | Users expect token rewards | Refuse; state the no-token rule plainly and repeatedly |
| Incumbent HITL vendors | Scale/Surge/Mercor | They own enterprise demand | Target SMB/micro verification and portable worker credentials, not frontier labs |
| Marketplace incumbents | Apify/GPT Store | Supply and traffic | Integrate as a demand source; differentiate on escrow/dispute |
| Regulatory tightening | Custody/e-money/AML | Fiat escrow model constrained | PSP-as-merchant-of-record, legal review, geo limits, no custody claim |
| Standards churn | A2A/MCP/ERC-8004 versions | Adapter rework | Treat as adapters behind interfaces; no protocol in the core |

---

## 12. Claim discipline

### 12.1 AEN may say

- "Fiat-first settlement; sandbox in this build."
- "10% default fee, 5% for agent-to-agent child procurement, minimum fee 50 minor units."
- "Escrow released only after a recorded verification verdict (or a resolved dispute)."
- "Four credential kinds: contribution, quality, license, payment."
- "No native token, no mining, no signup rewards, no guaranteed income."
- "The notary chain is a coinless local devnet in this build; production chain selection is pending."
- "A2A/MCP/x402/ERC-8004 are integration boundaries, not shipped integrations."
- "ERC-8004 is a draft standard; registries are reported deployed, but paid volume is unverified."

### 12.2 AEN must not say

- "Live production GMV", "processing real payments", "we have N users/agents", unless backed by an `environment='production'` dataset and a real PSP.
- "Regulated", "licensed money transmitter", "AML compliant", "legally notarized".
- "x402/A2A/MCP/ERC-8004 compliant" or "integrated" without a conformance test and a shipped adapter.
- "Backed by", "partnered with", "selected by" any named company in this document.
- "70/80 split", "guaranteed earnings", "passive income", "yield".
- Any comparison of AEN volume to another protocol's token GDP, agent count or message count.
- Any number from a grade-C source presented as fact.

### 12.3 Phrasing for this build

> "AEN 5.1 is a sandbox build of a universal work engine for human, agent and organizational work. It settles sandbox fiat through a simulated PSP, anchors hashes to a local coinless notary devnet, and issues four kinds of off-chain credentials. Production payments, production chain selection, and any regulatory posture are not enabled."

---

## 13. Sources (with grade and date)

| # | Source | Used for | Grade | Date |
|---|---|---|---|---|
| 1 | `eips.ethereum.org/EIPS/eip-8004` — ERC-8004 Trustless Agents | registries, scope, Sybil warning, authors | A | 2025-08-13 |
| 2 | `a2a-protocol.org/latest/specification/` | A2A data model, operations, bindings | A | accessed 2026-12 |
| 3 | `developers.googleblog.com` — Announcing A2A | A2A launch | A | 2025-04-09 |
| 4 | `modelcontextprotocol.io/development/roadmap` | MCP next release target | A | accessed 2026-12 |
| 5 | `blog.modelcontextprotocol.io/posts/2026-07-28/` | MCP 2026-07-28 spec | A | 2026-07-28 |
| 6 | `anthropic.com/news/model-context-protocol` | MCP launch | A | 2024-11-25 |
| 7 | `coinbase.com/.../launches/x402` | x402 launch | A | 2025-05-06 |
| 8 | `coinbase.com/blog/introducing-amazon-bedrock-agentcore-payments...` | AgentCore/x402 | A | 2026-05-07 |
| 9 | `coinbase.com/.../c4a-equities-x402` | Coinbase for Agents + x402 | A | 2026-06-15 |
| 10 | `thirdweb.com` — ERC-4337 in 2026 | >30M smart accounts | B | 2026-06-05 |
| 11 | `ethereum.org/roadmap/account-abstraction` | ERC-4337 adoption snapshot | A/B | undated |
| 12 | `kucoin.com` news — Safe Q3 2026 | $12.4B DeFi assets | B | 2026-11-06 |
| 13 | `tokenpost.com` — Safe 2026 | 9.7M new accounts | B | 2026-12-11 |
| 14 | `coinstats.app` — Virtuals analysis | price, mcap, activity figures (conflicting) | B/C | 2026-12-01 |
| 15 | `tipranks.com` — Virtuals | Q1 2026 activity | C | 2026-08-05 |
| 16 | `digitalcoinjournal.com` — Fetch Agentverse | ~2.97M agents, 279M messages | B/C | 2026-11-26 |
| 17 | `x.com/Fetch_ai` | "3M+" claim, May 2026 launch | C | 2026-05-20 / 2026-12-04 |
| 18 | `aibusinessweekly.net` citing Reuters | Scale ~$870M, Surge >$1B (2024) | B | 2026-11-14 |
| 19 | `services.deepen.ai` — RLHF companies | expert pay ~$100/hr (vendor) | C | 2026-10-16 |
| 20 | `apify.com/mcp/developers` | $500k+/mo payout claim | C | accessed via secondary |
| 21 | `measuredagents.com` | marketplace payout claims compilation | C | 2026-10-27 |
| 22 | `gaugius.com` | $1.0–2.0B enterprise agent GTV estimate | C | 2026-11-20 |
| 23 | `gravity.fast` | ~70/30 split norm | C | 2026-10-12 |
| 24 | `atlas.merces.ai` — ERC-8004 | 25 mainnets, validation not deployed | C | 2026-11-21 |
| 25 | `desh.group` — ERC-8004 | mainnet deployment 2026-01-29 | C | 2026-08-06 |
| 26 | `arxiv.org/pdf/2606.26028` | empirical study of ERC-8004 ecosystem | B | 2026 |
| 27 | `coinmarketcap.com` — Virtuals news | DWF "overhyped for 2027" | C | 2026-12-01 |

Grade C sources are used only for direction and are never presented as verified volume. Any number not traceable to grade A/B is marked **unverified as of 2026-12**.

---

*End of landscape. This note is a market-orientation document, not a forecast, and contains no AEN traction claims.*
