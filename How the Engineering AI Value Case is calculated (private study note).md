# How the Engineering AI Value Case is calculated (private study note)

Oct 24, 2026 · @Pratap

## The big picture

The tool answers one question: if we spend money to give engineers an AI tool, is what comes back worth more than what goes out, once the time value of money is allowed for? It then tests how fragile that answer is.

The logic is a straight line. Each step uses the result of the one before it:

1. Work out how many minutes one task really saves, after the time spent checking the AI's answer.
2. Turn that into hours released each year, using the number of engineers, tasks and working days.
3. Convert hours into money, but only the share that becomes real value (the realization factor).
4. Add any other money benefits.
5. Subtract running cost and the one-time cost to get the cash flow for years 0 to 3.
6. Discount each year back to today and add them up. That total is the NPV.
7. Work out the payback time.
8. Work out how much adoption is needed just to break even.
9. Repeat steps 1 to 6 with every assumption at its worst end, then at its best end (stress floor and upside).
10. Move one assumption at a time to see which one shifts the NPV most (the sensitivity chart).

One invented example runs through every step: an engineering knowledge search assistant for 40 engineers. All figures are illustrative, in rupees, with Indian digit grouping (₹17,82,000 = 17.82 lakh).

## Step 0: the inputs and their symbols

Every calculation below uses these 14 inputs. Each input is tagged Measured (it has a source, a date and a sample size) or Assumed (it has a reason and a low to high range). The example values are invented.

| Symbol | Input | Unit | Example (assumed range) | Tag in the example |
| --- | --- | --- | --- | --- |
| N | Engineers affected | people | 40 | Measured |
| C | Loaded cost per hour | ₹ per hour | 1,500 (1,200 to 1,800) | Assumed |
| Q | Tasks per engineer per working day | per day | 6 | Measured |
| D | Working days per year | days | 220 | Measured |
| t0 | Baseline time per task, no AI | minutes | 20 | Measured |
| t1 | AI-assisted time per task | minutes | 8 (6 to 12) | Assumed |
| v | Time to verify the AI answer | minutes | 3 (2 to 6) | Assumed |
| a1, a2, a3 | Adoption in years 1, 2, 3 | share of N | 30%, 55%, 70% (20 to 40, 40 to 65, 50 to 80) | Assumed |
| r | Realization factor | share of saved time | 50% (20% to 70%) | Assumed, always |
| I | One-time cost | ₹ | 25,00,000 (20,00,000 to 35,00,000) | Assumed |
| R | Annual run cost | ₹ per year | 8,00,000 (6,00,000 to 12,00,000) | Assumed |
| k | Discount rate | per year | 12% (10% to 15%) | Assumed |

Two things sit outside the arithmetic. Other benefit lines (for example avoided rework) can be added as extra money per year. Strategic benefits are words only. They are listed beside the result and never enter any number.

The range on an assumed input is used later, in step 9 (scenarios) and step 10 (sensitivity). The base case uses the middle value.

## Steps 1 to 3: from minutes saved to money

### Step 1. Net minutes saved per task

The AI does not save the whole baseline time. The engineer still has to check the answer, and that checking time is subtracted.

```latex
s = \max\bigl(0,\; t_0 - (t_1 + v)\bigr)
```

Example: 20 − (8 + 3) = 9 minutes. The max(0, ...) means a tool that is slower than the old way is counted as saving nothing, not as a negative benefit. Its costs still count in step 5, so the case simply gets worse.

### Step 2. Hours released per year

Multiply out who uses it, how often, and how much each use saves.

```latex
H_y = \frac{N \times a_y \times Q \times D \times s}{60}
\qquad\qquad
FTE_y = \frac{H_y}{D \times 8}
```

Year 1 in small steps: 40 engineers × 30% adoption = 12 engineers using it. 12 × 6 tasks a day = 72 tasks a day. 72 × 220 days = 15,840 tasks a year. 15,840 × 9 minutes = 142,560 minutes. Divided by 60 = **2,376 hours**.

FTE is a way to picture the hours: 2,376 hours divided by 1,760 working hours (220 days × 8) is 1.35 full-time engineers' worth of time. It is for reading only and is never turned into money by itself.

### Step 3. From hours to money

Saved hours are not cash. Cash appears only if the time is redeployed to useful work or a cost actually goes away. The realization factor r is the share of saved time that does so.

```latex
V_y^{\text{time}} = H_y \times C \times r
```

| Year | Hours released | FTE | Hours at full cost (H × C) | Realized value (× r = 0.5) |
| --- | --- | --- | --- | --- |
| 1 | 2,376 | 1.35 | ₹35,64,000 | ₹17,82,000 |
| 2 | 4,356 | 2.48 | ₹65,34,000 | ₹32,67,000 |
| 3 | 5,544 | 3.15 | ₹83,16,000 | ₹41,58,000 |

The tool never fills in r for you. It is the assumption that moves the answer most (see the section on the realization factor below).

## Steps 4 to 6: cash flow, discounting and NPV

### Step 4. Other benefit lines

Any extra money benefit (avoided rework, avoided delay) is added to that year's value. The example has none, so the total value equals the time value.

```latex
V_y = V_y^{\text{time}} + \sum \text{other benefit lines}_y
```

Measured lines count in every scenario. Assumed lines are left out of the stress floor (step 9). Strategic benefits are never added here.

### Step 5. Cash flow each year

Year 0 holds the one-time cost. Each later year holds the value minus the running cost.

```latex
CF_0 = -I \qquad\qquad CF_y = V_y - R \quad (y = 1, 2, 3)
```

Example: CF0 = −₹25,00,000. CF1 = 17,82,000 − 8,00,000 = ₹9,82,000. CF2 = 32,67,000 − 8,00,000 = ₹24,67,000. CF3 = 41,58,000 − 8,00,000 = ₹33,58,000.

### Step 6. Discount and add up: the NPV

A rupee in year 3 is worth less than a rupee today, because today's rupee could be earning the discount rate k. Each year's cash flow is divided by (1 + k) raised to the year number, and the results are added.

```latex
NPV = \sum_{y=0}^{3} \frac{CF_y}{(1+k)^y} = -I + \frac{CF_1}{1.12} + \frac{CF_2}{1.12^2} + \frac{CF_3}{1.12^3}
```

| Year | Cash flow | Discount factor 1 / 1.12^y | Present value |
| --- | --- | --- | --- |
| 0 | −₹25,00,000 | 1.000000 | −₹25,00,000 |
| 1 | ₹9,82,000 | 0.892857 | ₹8,76,786 |
| 2 | ₹24,67,000 | 0.797194 | ₹19,66,677 |
| 3 | ₹33,58,000 | 0.711780 | ₹23,90,158 |
| **NPV** |  |  | **₹27,33,621** |

Reading it: after earning the 12% required return on the money tied up, the case still leaves ₹27.3 lakh. A positive NPV means the case clears the required return. A negative NPV means it does not.

Timing convention: cash flows fall at the end of each year, and year 0 is not discounted. The NPV formula itself is checked against Martin's chapter (section 35.3.1). The timing convention is standard practice, not something the chapter states.

## Steps 7 and 8: payback and break-even adoption

### Step 7. Payback

Payback is the time until the money back has covered the money put in. It uses the plain cash flows, not the discounted ones, which is how Martin defines it (section 35.3).

| After year | Cash flow that year | Running total |
| --- | --- | --- |
| 0 | −₹25,00,000 | −₹25,00,000 |
| 1 | ₹9,82,000 | −₹15,18,000 |
| 2 | ₹24,67,000 | +₹9,49,000 |

The running total crosses zero during year 2. The fraction of year 2 needed is the amount still owed at the start of year 2, divided by that year's cash flow.

```latex
\text{payback} = (y - 1) + \frac{\lvert \text{running total at end of year } y-1 \rvert}{CF_y}
= 1 + \frac{15{,}18{,}000}{24{,}67{,}000} = 1.62 \text{ years}
```

Payback ignores the time value of money and everything after it happens. That is why NPV is the headline figure and payback is a supporting one. If the running total never reaches zero within 3 years, the tool says "not within 3 years".

### Step 8. Break-even adoption

Question: how low can adoption fall before the NPV reaches exactly zero? The tool scales the whole adoption curve (30%, 55%, 70%) by one multiplier m and finds the m that gives NPV = 0.

This has an exact answer, with no trial and error, because the time benefit is directly proportional to adoption. Double adoption and the time benefit doubles. Everything else (costs, other benefits) does not depend on adoption. So:

```latex
NPV(m) = -PV_{\text{cost}} + PV_{\text{other}} + m \times PV_{\text{time}} = 0
\quad\Rightarrow\quad
m = \frac{PV_{\text{cost}} - PV_{\text{other}}}{PV_{\text{time}}}
```

The three pieces for the example, each discounted at 12%:

- PV of cost = I + PV of run costs = 25,00,000 + 19,21,465 = ₹44,21,465
- PV of other benefits = ₹0
- PV of time benefit = 15,91,071 + 26,04,432 + 29,59,582 = ₹71,55,086 (the year 1, 2 and 3 values discounted)

m = 44,21,465 ÷ 71,55,086 = **0.618**. The adoption curve can fall to 61.8% of the plan (18.5%, 34.0%, 43.3% in years 1 to 3) before the case stops paying. If the required adoption comes out above 100% in any year, the tool reports that break-even is not reachable.

This step is this project's own algebra on the NPV formula. It is not taken from the source chapter.

## Steps 9 and 10: scenarios and sensitivity

### Step 9. Stress floor, base and upside

Steps 1 to 6 are run three times. Only the assumed inputs change. Measured inputs stay exactly as entered.

| Input | Stress floor | Base | Upside |
| --- | --- | --- | --- |
| C, cost per hour | 1,200 | 1,500 | 1,800 |
| t1, AI-assisted minutes | 12 | 8 | 6 |
| v, verification minutes | 6 | 3 | 2 |
| a1, a2, a3, adoption | 20%, 40%, 50% | 30%, 55%, 70% | 40%, 65%, 80% |
| r, realization factor | 20% | 50% | 70% |
| I, one-time cost | 35,00,000 | 25,00,000 | 20,00,000 |
| R, annual run cost | 12,00,000 | 8,00,000 | 6,00,000 |
| k, discount rate | 15% | 12% | 10% |

"Worst" depends on the input. A higher C helps, so its worst end is the low value. A higher t1 hurts, so its worst end is the high value.

The floor shows the effect clearly. Net saving per task falls to 20 − (12 + 6) = 2 minutes. Hours released are only 352, 704 and 880. Value is 352 × 1,200 × 0.2 = ₹84,480 in year 1.

| Scenario | Net minutes saved | Hours, years 1 to 3 | NPV |
| --- | --- | --- | --- |
| Stress floor | 2 | 352 / 704 / 880 | −₹58,99,784 (−59.0 lakh) |
| Base | 9 | 2,376 / 4,356 / 5,544 | ₹27,33,621 (27.3 lakh) |
| Upside | 12 | 4,224 / 6,864 / 8,448 | ₹1,64,91,281 (1.65 crore) |

**Share of benefit that survives.** Take the present value of the benefit in the stress floor (₹3,40,086) and divide by the base (₹71,55,086). The answer is 4.75%, shown as 5%. Read it as: if everything uncertain goes wrong at once, only a twentieth of the expected benefit is left, so this case rests almost entirely on assumptions. It is not a probability. All-worst and all-best at once are extreme cases that bound the answer. They are not forecasts.

### Step 10. Sensitivity: which assumption matters most

For each assumed input, the tool moves it from its low value to its high value while every other input stays at base, and records the NPV at each end. The bar length is the gap between them.

```latex
\text{swing}_i = \bigl\lvert NPV(x_i = \text{high}) - NPV(x_i = \text{low}) \bigr\rvert
```

| Rank | Input moved (others at base) | NPV at low value | NPV at high value | Swing |
| --- | --- | --- | --- | --- |
| 1 | r: 20% to 70% | −₹15,59,431 | ₹55,95,656 | ₹71,55,086 |
| 2 | t1: 6 to 12 minutes | ₹43,23,640 | −₹4,46,417 | ₹47,70,057 |
| 3 | v: 2 to 6 minutes | ₹35,28,631 | ₹3,48,592 | ₹31,80,038 |

The chart in the tool shows all ten assumed inputs this way. Two cautions. Moving one input at a time ignores combinations, which is why the stress floor exists. And the ranking depends on the ranges you typed: a wider range on an input makes its bar longer, whether or not the input truly matters.

## Why the realization factor matters most

The same case, with only r changed. Everything else stays at base.

| Realization factor r | Realized value, year 3 | NPV |
| --- | --- | --- |
| 20% | ₹16,63,200 | −₹15,59,431 |
| 30.9% (break-even) | ₹25,70,000 approx. | ₹0 |
| 50% (base) | ₹41,58,000 | ₹27,33,621 |
| 70% | ₹58,21,200 | ₹55,95,656 |

The break-even value comes from the same linear trick as step 8. NPV rises in a straight line with r, so the r that gives NPV = 0 is the base r scaled by cost over benefit.

```latex
r^{*} = r_{\text{base}} \times \frac{PV_{\text{cost}} - PV_{\text{other}}}{PV_{\text{time}}} = 0.5 \times \frac{44{,}21{,}465}{71{,}55{,}086} = 0.309
```

In words: this example pays back only if about 31% or more of the saved time turns into real value. At 20% it loses money, at 50% it earns ₹27.3 lakh. That is a larger swing than the AI tool's own speed (t1) produces over its whole range.

The point for real use: an engineer saving 9 minutes does not add money to the company by itself. The case becomes real when someone commits to what the freed time is used for, such as clearing a backlog, taking on more customer work or avoiding a hire. Martin's chapter makes the same point from the other side: the benefit side of an investment is the part that is rarely measured, so projections rest on unsubstantiated assumptions.

## What is checked, what is my own method, and what it does not do

Only the finance core is checked against a published source: Peter G. Martin, "Automation Benefits and Project Justifications", chapter 35, pages 441 to 453, of a handbook with the running header ABoK2005. The full book citation (editors, publisher) is still to be confirmed from the book itself. The rest is this project's own design, and the repo's METHOD.md labels it that way.

| Part | Status |
| --- | --- |
| NPV = discounted inflows minus the initial investment (step 6) | Checked, Martin section 35.3.1 |
| Payback = time for cumulative inflows to cover the investment (step 7) | Checked, Martin section 35.3 |
| Lifecycle cost = price + engineering + installation + NPV of ongoing costs (the cost side) | Checked, Martin section 35.4 |
| Counting running costs against the inflows | Checked, with a caveat: Martin calls it the more complete method and says it is seldom done |
| End-of-year timing, year 0 not discounted (step 6) | Own method, standard practice |
| Netting off verification time (step 1) | Own method |
| Realization factor (step 3) | Own method |
| Break-even adoption multiplier (step 8) | Own method, exact algebra |
| Stress floor, upside and sensitivity (steps 9 and 10) | Own method |
| IRR | Not built. Martin defines it in section 35.3.2 |

**What the model does not do.** Knowing these limits matters as much as knowing the formulas.

- It treats adoption, time per task and cost as independent. In real life they move together.
- It stops at 3 years. Value or cost after year 3 is ignored.
- It uses one realization factor for the whole case, although real redeployment varies by team.
- It has no benefit decay. Martin reports that measured benefit tends to fall over a system's life when nobody tracks it. This is a candidate for a later version.
- It does not model project failure, tax, or inflation. The discount rate is taken as given.
- It never predicts how well any AI tool performs. Every performance figure is an input you type and tag.
- The 3.4 to 1 benefit-to-cost ratio in Martin's chapter is a best-practice result from a small sample. It is not used anywhere in the tool.

## Cheat sheet: every formula in one place

Symbols: N engineers, C cost per hour, Q tasks per day, D working days, t0 baseline minutes, t1 AI minutes, v verification minutes, a adoption, r realization factor, I one-time cost, R annual run cost, k discount rate, y year (1 to 3).

```latex
\begin{aligned}
&1.\; s = \max\bigl(0,\; t_0 - (t_1 + v)\bigr) &&\text{net minutes saved per task}\\
&2.\; H_y = \frac{N \, a_y \, Q \, D \, s}{60} &&\text{hours released in year } y\\
&\;\;\;\; FTE_y = \frac{H_y}{8D} &&\text{capacity picture, not money}\\
&3.\; V_y^{\text{time}} = H_y \, C \, r &&\text{realized value of saved time}\\
&4.\; V_y = V_y^{\text{time}} + \textstyle\sum \text{other benefit lines}_y &&\text{strategic benefits excluded}\\
&5.\; CF_0 = -I, \quad CF_y = V_y - R &&\text{cash flow}\\
&6.\; NPV = \sum_{y=0}^{3} \frac{CF_y}{(1+k)^y} &&\text{headline figure}\\
&7.\; \text{payback} = (y-1) + \frac{\lvert \text{cumulative}_{y-1} \rvert}{CF_y} &&\text{first year cumulative} \ge 0\\
&8.\; m = \frac{PV_{\text{cost}} - PV_{\text{other}}}{PV_{\text{time}}} &&\text{break-even multiplier on adoption}\\
&\;\;\;\; PV_{\text{cost}} = I + \sum_{y} \frac{R}{(1+k)^y} &&\\
&9.\; \text{survives} = \frac{PV_{\text{benefit, stress floor}}}{PV_{\text{benefit, base}}} &&\text{share of benefit not resting on assumptions}\\
&10.\; \text{swing}_i = \lvert NPV(x_i^{\text{high}}) - NPV(x_i^{\text{low}}) \rvert &&\text{one input at a time}\\
&\;\;\;\;\; r^{*} = r_{\text{base}} \times \frac{PV_{\text{cost}} - PV_{\text{other}}}{PV_{\text{time}}} &&\text{break-even realization factor}
\end{aligned}
```

Example answers to check your understanding: s = 9 minutes. Year 1 hours = 2,376. Year 1 value = ₹17,82,000. NPV = ₹27,33,621. Payback = 1.62 years. Break-even adoption multiplier = 0.618. Break-even realization factor = 30.9%.
