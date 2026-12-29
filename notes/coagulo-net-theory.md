---
title: Theory behind Coagulo-Net
description: Blood coagulation, the two ODE models that describe it, and how a physics-informed neural network infers their rate constants.
date: 2026-12-29
tags: [PINNs, coagulation, thrombosis, inverse problems]
---

<style>
.cn-wide { width: min(70rem, 100vw - 2.5rem); }
.cn-wide table { width: 100%; }
.cn-scroll { overflow-x: auto; }
.cn-fig { margin: 1.5rem 0 0; }
.cn-fig svg { display: block; width: 100%; min-width: 34rem; height: auto; font-family: var(--body); }
.cn-fig figcaption { margin-top: 0.75rem; color: var(--soft); font-size: 0.95rem; }
.cn-toc { background: var(--tint); border-radius: 0.75rem; padding: 1rem 1.25rem; }
.cn-toc summary { cursor: pointer; font-weight: 600; }
.cn-toc ul { margin: 0.75rem 0 0; }
.prose > h2 { border-top: 1px solid var(--line); padding-top: 1.75rem; }
.prose td { vertical-align: top; }
</style>

This note explains the theory behind **Coagulo-Net**, the method of Qian et al., *Neural Networks* 180 (2024) 106732, [doi:10.1016/j.neunet.2024.106732](https://doi.org/10.1016/j.neunet.2024.106732). It starts from the biology of clotting, builds up the mathematics one concept at a time, and ends with the limits of the approach.

> Educational material, not clinical advice. The patient in section 5 is fictional.

**Sources.** "The paper" always means Qian et al.; its equations, tables and figures are cited by number. "The released code" means the repository published by its authors. Codes such as [R1] link to the [reference list](#8-references), which also says whether the full text or only the abstract was consulted. Sentences that start with **Interpretation** are the reading of this note, not a statement from a source.

<details class="cn-toc">
<summary>Contents</summary>

- [1. The problem](#1-the-problem)
- [2. The key players](#2-the-key-players)
  - [2.1 The cascade as the two models use it](#21-the-cascade-as-the-two-models-use-it)
  - [2.2 Each entity](#22-each-entity)
  - [2.3 The thrombin generation curve](#23-the-thrombin-generation-curve)
- [3. From biology to model](#3-from-biology-to-model)
- [4. Concept cards](#4-concept-cards)
  - [Card 1: Mass action](#card-1-mass-action)
  - [Card 2: Michaelis-Menten](#card-2-michaelis-menten)
  - [Card 3: From a reaction scheme to an ODE system](#card-3-from-a-reaction-scheme-to-an-ode-system)
  - [Card 4: Stiffness](#card-4-stiffness)
  - [Card 5: Forward against inverse problem](#card-5-forward-against-inverse-problem)
  - [Card 6: The network as a function of time](#card-6-the-network-as-a-function-of-time)
  - [Card 7: Automatic differentiation](#card-7-automatic-differentiation)
  - [Card 8: The ODE residual](#card-8-the-ode-residual)
  - [Card 9: The combined loss and its weights](#card-9-the-combined-loss-and-its-weights)
  - [Card 10: Input and output scaling](#card-10-input-and-output-scaling)
  - [Card 11: Log-parameters and Adam](#card-11-log-parameters-and-adam)
  - [Card 12: Identifiability, structural and practical](#card-12-identifiability-structural-and-practical)
  - [Card 13: Coagulo-Net as a whole](#card-13-coagulo-net-as-a-whole)
  - [Reproducibility notes](#reproducibility-notes)
- [5. One patient, step by step](#5-one-patient-step-by-step)
- [6. Limits](#6-limits)
- [7. Glossary](#7-glossary)
- [8. References](#8-references)

</details>

## 1. The problem

Blood must clot where a vessel is injured, and nowhere else. Haemostasis does this in two linked steps: platelets form a plug, then a chain of enzyme reactions turns fibrinogen into a fibrin net that holds the plug together [[R1](#r1)]. Too little of this gives bleeding; too much gives thrombosis, a clot inside an intact vessel [[R1](#r1), [R3](#r3)]. Thromboembolic conditions were estimated to account for 1 in 4 deaths worldwide in 2010, and venous thromboembolism has an incidence of 115 to 269 per 100,000 people per year [[R4](#r4)].

Two example causes, on the two sides of the balance:

- **Haemophilia A** (missing factor VIII) and **haemophilia B** (missing factor IX): in the severe form, factor activity in plasma is under 1 %. Incidence worldwide is about 1 in 5,000 newborns for A and 1 in 30,000 for B, higher in boys than in girls [[R5](#r5)].
- **Factor V Leiden**: factor V resists being switched off by activated protein C. One Brazilian case-control study reports an odds ratio of 10.1 for deep vein thrombosis [[R25](#r25)]. This is a single study, not a pooled estimate.

**What is done today.** Routine clotting times (PT, aPTT) and the thrombin generation assay measure the whole system at once. Mathematical models of the cascade go further: they predict what happens when one factor changes, which no single test can do. The paper's motivation is that **not all rate constants of such a model can be measured**, and that the usual estimation methods (least squares, maximum likelihood, Bayesian, global optimisation) are "time and labor-intensive", work only under specific assumptions, and need fine-tuning.

**Where that falls short.** Even with good data, a thrombin curve carries little information: most curves can be described by about four numbers, and a six-reaction model can reproduce any of them in several different ways, so a good fit does not validate a mechanism [[R50](#r50)]. Fitting a detailed model to thrombin curves alone is "highly under-determined" [[R53](#r53)], and no current model predicted thrombin generation across a cohort of 348 healthy people [[R51](#r51)]. This is the landscape Coagulo-Net enters: **it offers a new way to estimate constants, not a new way to get more information out of the data.**

## 2. The key players

**Naming.** A letter "a" means activated: factor X is the inactive precursor (zymogen), Xa the active enzyme [[R1](#r1)]. A superscript $m$ means bound to a platelet membrane.

### 2.1 The cascade as the two models use it

<figure class="cn-fig">
<div class="cn-scroll">
<svg viewBox="0 0 720 730" role="img" aria-labelledby="cn-t cn-d" xmlns="http://www.w3.org/2000/svg">
<title id="cn-t">The coagulation cascade as used by the two models</title>
<desc id="cn-d">Tissue factor and VIIa form TF:VIIa, which activates IXa and Xa. XIa also activates IXa. IXa with VIIIa forms tenase, which activates Xa. Xa with Va forms prothrombinase, which makes thrombin; Xa also makes some thrombin directly. Thrombin makes fibrin and activates platelets, Va, VIIIa and protein C. TFPI inhibits TF:VIIa and Xa. Antithrombin inhibits IXa, Xa and thrombin. Activated protein C destroys Va and VIIIa.</desc>
<defs>
<marker id="cn-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0.5 L10 5 L0 9.5 z" style="fill:var(--soft)"/></marker>
<marker id="cn-i" viewBox="0 0 4 14" refX="3" refY="7" markerWidth="3" markerHeight="10" orient="auto"><path d="M2.5 0 V14" style="stroke:var(--mark);stroke-width:3"/></marker>
</defs>
<g style="fill:none;stroke:var(--soft);stroke-width:1.6;stroke-linejoin:round">
<path d="M125 62V105" marker-end="url(#cn-a)"/>
<path d="M205 62V105" marker-end="url(#cn-a)"/>
<path d="M245 130H275V215H314" marker-end="url(#cn-a)"/>
<path d="M228 154V395H314" marker-end="url(#cn-a)"/>
<path d="M370 154V194" marker-end="url(#cn-a)"/>
<path d="M370 235V285" marker-end="url(#cn-a)"/>
<path d="M370 334V380" marker-end="url(#cn-a)"/>
<path d="M370 429V475" marker-end="url(#cn-a)"/>
<path d="M370 524V569" marker-end="url(#cn-a)"/>
<path d="M370 630V674" marker-end="url(#cn-a)"/>
<path d="M535 310H446" marker-end="url(#cn-a)"/>
<path d="M535 500H446" marker-end="url(#cn-a)"/>
<path d="M85 381V310H294" marker-end="url(#cn-a)"/>
<path d="M105 429V500H294" marker-end="url(#cn-a)"/>
<path d="M295 600H60V430" marker-end="url(#cn-a)"/>
<path d="M445 596H580V521" marker-end="url(#cn-a)"/>
<path d="M445 606H664V405H636" marker-end="url(#cn-a)"/>
<path d="M445 616H690V310H626" marker-end="url(#cn-a)"/>
<path d="M335 429V452H270V585H294" marker-end="url(#cn-a)"/>
</g>
<g style="fill:none;stroke:var(--mark);stroke-width:1.6;stroke-dasharray:5 4;stroke-linejoin:round">
<path d="M100 195V156" marker-end="url(#cn-i)"/>
<path d="M130 215H205V415H313" marker-end="url(#cn-i)"/>
<path d="M520 215H427" marker-end="url(#cn-i)"/>
<path d="M480 215V395H427" marker-end="url(#cn-i)"/>
<path d="M480 395V584H447" marker-end="url(#cn-i)"/>
<path d="M580 381V332" marker-end="url(#cn-i)"/>
<path d="M580 429V478" marker-end="url(#cn-i)"/>
</g>
<rect x="30" y="18" width="130" height="44" rx="9" style="fill:var(--tint);stroke:var(--line);stroke-width:1.6"/>
<text x="95" y="37" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">Tissue factor</text>
<text x="95" y="54" text-anchor="middle" style="fill:var(--soft);font-size:12px;font-weight:400">exposed by injury</text>
<rect x="190" y="18" width="90" height="44" rx="9" style="fill:var(--tint);stroke:var(--line);stroke-width:1.6"/>
<text x="235" y="45" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">VIIa</text>
<rect x="85" y="106" width="160" height="48" rx="9" style="fill:var(--bg);stroke:var(--accent);stroke-width:1.6"/>
<text x="165" y="127" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">TF:VIIa</text>
<text x="165" y="144" text-anchor="middle" style="fill:var(--soft);font-size:12px;font-weight:400">extrinsic tenase</text>
<rect x="300" y="106" width="140" height="48" rx="9" style="fill:var(--tint);stroke:var(--line);stroke-width:1.6"/>
<text x="370" y="127" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">XIa</text>
<text x="370" y="144" text-anchor="middle" style="fill:var(--soft);font-size:12px;font-weight:400">input, 8-equation model</text>
<rect x="315" y="195" width="110" height="40" rx="9" style="fill:var(--tint);stroke:var(--line);stroke-width:1.6"/>
<text x="370" y="220" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">IXa</text>
<rect x="295" y="286" width="150" height="48" rx="9" style="fill:var(--bg);stroke:var(--accent);stroke-width:1.6"/>
<text x="370" y="307" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">Tenase VIIIa:IXa</text>
<text x="370" y="324" text-anchor="middle" style="fill:var(--soft);font-size:12px;font-weight:400">on platelets</text>
<rect x="315" y="381" width="110" height="48" rx="9" style="fill:var(--tint);stroke:var(--line);stroke-width:1.6"/>
<text x="370" y="410" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">Xa</text>
<rect x="295" y="476" width="150" height="48" rx="9" style="fill:var(--bg);stroke:var(--accent);stroke-width:1.6"/>
<text x="370" y="497" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">Prothrombinase Va:Xa</text>
<text x="370" y="514" text-anchor="middle" style="fill:var(--soft);font-size:12px;font-weight:400">on platelets</text>
<rect x="295" y="570" width="150" height="60" rx="9" style="fill:var(--accent);stroke:var(--accent);stroke-width:1.6"/>
<text x="370" y="605" text-anchor="middle" style="fill:var(--on-accent);font-size:17px;font-weight:600">Thrombin IIa</text>
<rect x="305" y="675" width="130" height="40" rx="9" style="fill:var(--tint);stroke:var(--line);stroke-width:1.6"/>
<text x="370" y="700" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">Fibrin Ia</text>
<rect x="20" y="381" width="130" height="48" rx="9" style="fill:var(--tint);stroke:var(--line);stroke-width:1.6"/>
<text x="85" y="402" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">Platelet</text>
<text x="85" y="419" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">activation</text>
<rect x="30" y="195" width="100" height="40" rx="9" style="fill:var(--bg);stroke:var(--mark);stroke-width:1.6"/>
<text x="80" y="220" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">TFPI</text>
<rect x="520" y="195" width="130" height="40" rx="9" style="fill:var(--bg);stroke:var(--mark);stroke-width:1.6"/>
<text x="585" y="220" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">Antithrombin</text>
<rect x="535" y="290" width="90" height="40" rx="9" style="fill:var(--tint);stroke:var(--line);stroke-width:1.6"/>
<text x="580" y="315" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">VIIIa</text>
<rect x="525" y="381" width="110" height="48" rx="9" style="fill:var(--bg);stroke:var(--mark);stroke-width:1.6"/>
<text x="580" y="402" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">Activated</text>
<text x="580" y="419" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">protein C</text>
<rect x="535" y="480" width="90" height="40" rx="9" style="fill:var(--tint);stroke:var(--line);stroke-width:1.6"/>
<text x="580" y="505" text-anchor="middle" style="fill:var(--ink);font-size:14px;font-weight:600">Va</text>
<rect x="500" y="20" width="22" height="14" rx="4" style="fill:var(--tint);stroke:var(--line);stroke-width:1.6"/><text x="532" y="32" style="fill:var(--soft);font-size:13px">factor or cell</text>
<rect x="500" y="44" width="22" height="14" rx="4" style="fill:var(--bg);stroke:var(--accent);stroke-width:1.6"/><text x="532" y="56" style="fill:var(--soft);font-size:13px">enzyme complex</text>
<rect x="500" y="68" width="22" height="14" rx="4" style="fill:var(--bg);stroke:var(--mark);stroke-width:1.6"/><text x="532" y="80" style="fill:var(--soft);font-size:13px">inhibitor</text>
</svg>
</div>
<figcaption>The coagulation cascade, merging both models. Solid arrows make or activate; dashed lines with a bar inhibit or destroy.</figcaption>
</figure>

TFPI blocks TF:VIIa after it has bound Xa (Eq. B.5). The picture merges the two models, and each one uses only a part of it:

- **Zarnitsina's model, 8 equations** [[R13](#r13), [R55](#r55)]: starts from factor XIa (the intrinsic pathway), has no tissue factor and no platelets, and *does* include activated protein C. Tenase and prothrombinase are not separate species but "quick variables" $Z$ and $W$ computed from the others.
- **Susree's model, 34 equations** [[R14](#r14)]: starts from tissue factor (the extrinsic pathway), has platelets and membrane-bound forms of many factors (10 bound species and 2 bound complexes out of 34), and leaves protein C out, because there is no vessel wall in a test tube.

### 2.2 Each entity

The "Model" column is the starting concentration used by Susree and Anand [[R14](#r14)], which is also the paper's Table 5. Where two numbers are given, they are the inactive and the active form. These values are nearly the Hockin set as listed by [[R16](#r16)], so the two are **not** independent sources. "Independent value" holds a value from a different source, where one was found.

<div class="cn-wide">

| Entity | What it is and does | Model (nM) | Independent value | How it is measured |
| --- | --- | --- | --- | --- |
| **Prothrombin II / thrombin IIa** | IIa is the central enzyme: it cuts fibrinogen, and activates V, VIII, XI and platelets [[R8](#r8)] | 1400 / 0.14 | none found | thrombin generation assay (section 2.3); single-factor assay [[R8](#r8)] |
| **V / Va** | cofactor of Xa in prothrombinase, which makes thrombin about $10^5$ times faster than Xa alone [[R1](#r1), [R20](#r20)] | 20 / 0.002 | none found | single-factor assay [[R8](#r8)] |
| **VII / VIIa** | VIIa with tissue factor starts the extrinsic pathway [[R3](#r3)] | 10 / 0.1 (the released code uses 0.001) | VIIa mean 3.6 ng/mL, range 0.5 to 8.4 [[R18](#r18)] | VIIa needs a clotting assay with a mutant tissue factor [[R18](#r18)] |
| **VIII / VIIIa** | cofactor of IXa in tenase; carried in blood by von Willebrand factor [[R26](#r26)] | 0.7 / 0.00007 | about 0.7 nM [[R26](#r26)] | single-factor assay [[R8](#r8)] |
| **IX / IXa** | enzyme of tenase; activated by TF:VIIa [[R3](#r3)] and by XIa [[R17](#r17)] | 90 / 0.009 | about 90 nM [[R26](#r26)] | single-factor assay [[R8](#r8)] |
| **X / Xa** | enzyme of prothrombinase; made by TF:VIIa and by tenase [[R1](#r1), [R3](#r3)] | 170 / 0.017 | 160 nM in the Hockin set (**differs**) [[R16](#r16)] | single-factor assay [[R8](#r8)] |
| **XI / XIa** | activates IX; its deficiency gives mild bleeding [[R17](#r17)] | not in Susree's model; **the input of Zarnitsina's model at 0.3 nM** | none found | single-factor assay [[R8](#r8)] |
| **Fibrinogen I / fibrin Ia** | thrombin turns soluble fibrinogen into the insoluble fibrin net [[R21](#r21)] | 7000 / 0.70 | 1.5 to 4 g/L at 340 kDa, i.e. 4.4 to 11.8 µM (calculated from [[R21](#r21)]) | not covered by the sources used here |
| **TFPI** | tissue factor pathway inhibitor: blocks Xa and TF:VIIa [[R3](#r3), [R22](#r22)] | 2.5 | about 1.6 nM in plasma, roughly 80 % bound to lipoprotein, and most TFPI sits on the vessel wall (**differs**) [[R3](#r3)] | not covered by the sources used here |
| **Antithrombin (ATIII)** | traps IIa, IXa, Xa and XIa in inactive 1:1 complexes; heparin speeds this up greatly [[R1](#r1), [R23](#r23)] | 3400 | about 2500 nM (**differs**) [[R23](#r23)] | single-factor assay [[R8](#r8)] |
| **Protein C / APC** | thrombin bound to thrombomodulin activates it; APC then destroys Va and VIIIa [[R1](#r1), [R24](#r24)] | left out of Susree's model [[R14](#r14)]; **present in Zarnitsina's model as** $c_7$ | none found | single-factor assay [[R8](#r8)] |
| **Tissue factor (TF)** | sits in the vessel wall, exposed by injury; with VIIa it raises VIIa activity by at least $10^5$ [[R1](#r1), [R3](#r3), [R19](#r19)] | 0.025 (a chosen experimental dose, not a patient value) | blood level disputed: under 0.4 pM active TF in one laboratory's patients [[R19](#r19)] | not a routine test |
| **Platelets** | supply the phosphatidylserine surface on which tenase and prothrombinase form [[R27](#r27)] | 10 nM, which stands for a normal count of 150,000 to 350,000 per µL; binding sites per platelet: X 2700, II 2000, IX 250, IXa 550, V 2700, VIII 750 [[R14](#r14)] | not applicable | full blood count |

</div>

**What high or low values mean.** For most single factors the effect on thrombin is modest: in synthetic plasma, varying one factor between 50 % and 150 % changes thrombin generation only a little, and **prothrombin and antithrombin dominate**. Moving all procoagulants and all inhibitors in opposite directions changes total thrombin 28-fold [[R28](#r28)].

**What is missing.** The sources used here give no independent plasma levels for II, V, X, XI or protein C, no normal level of circulating APC, and no description of the assay of each single factor.

### 2.3 The thrombin generation curve

This is the one measurement that matters here. Tissue factor and phospholipids start clotting in a plasma sample; thrombin cuts a substrate that becomes fluorescent; the slope of the signal, calibrated against a known thrombin activity in a parallel sample, gives thrombin in nM over time [[R6](#r6), [R8](#r8)]. The usual method is calibrated automated thrombography (CAT) [[R9](#r9)]. The curve is summarised by four quantities [[R8](#r8)]:

| Quantity | Meaning | Unit |
| --- | --- | --- |
| Lag time | start of the reaction to the first thrombin; about when fibrin appears | min |
| Peak | highest thrombin concentration | nM |
| Time to peak | start of the reaction to the peak | min |
| ETP (endogenous thrombin potential) | area under the curve | nM·min |

It shows the balance between thrombin production and inhibition, which PT and aPTT do not: those miss defects of the natural anticoagulants [[R7](#r7), [R8](#r8)]. Thrombin generation is low in clinically significant factor deficiencies and under anticoagulants, and high in thrombophilia [[R8](#r8)]. Two concrete figures:

- Haemophilia patients with inhibitors had a mean peak of 19.9 nM (n = 12) against 230.5 nM in healthy men (n = 24) [[R11](#r11)].
- Among 914 patients after a first venous thrombosis, those who had a recurrence had a higher thrombin generation, 419.5 against 349.2 nM, with standard deviations near 110 nM, so the groups overlap a lot [[R12](#r12)].

**Reference ranges differ between laboratories, reagents and tissue factor dose** [[R9](#r9)]. In platelet-poor plasma:

| Source | Tissue factor | Lag time (min) | Peak (nM) | Time to peak (min) | ETP (nM·min) |
| --- | --- | --- | --- | --- | --- |
| ELSA-Brasil, 2.5 to 97.5 % [[R9](#r9)] | low, about 1 pM | 3.0 to 10.3 | 103 to 398 | 5.6 to 16.0 | 1135 to 2518 |
| ELSA-Brasil, 2.5 to 97.5 % [[R9](#r9)] | high, about 5 pM | 1.4 to 3.7 | 256 to 479 | 3.4 to 6.7 | 1414 to 2658 |
| Olga et al. [[R10](#r10)] | not stated in the abstract | not given | 164 to 381 | not given | 1102 to 2332 |

The data in the paper come from **synthetic plasma at 25 pM tissue factor** [[R14](#r14)], five to twenty-five times the usual dose, so its peak of 567 nM must **not** be compared with these patient ranges.

## 3. From biology to model

| What is known | Where it enters the model | How |
| --- | --- | --- |
| Which protein activates which | the shape of $\mathbf{g}(\mathbf{u},t)$, the right-hand side of the ODEs | Appendix A (8 species) and Appendix B (34 species) of the paper |
| Rate of a two-body reaction | a term of $\mathbf{g}$ | mass action, $k\,[\mathrm{A}][\mathrm{B}]$ ([card 1](#card-1-mass-action)) |
| Rate of an enzyme that saturates | a term of $\mathbf{g}$ | Michaelis-Menten, $k_\mathrm{cat}[\mathrm{E}][\mathrm{S}]/(K_M+[\mathrm{S}])$ ([card 2](#card-2-michaelis-menten)) |
| Rate constants measured in the literature | fixed numbers in $\mathbf{g}$ | Appendices A and B; some values in the released code differ from the printed ones |
| Rate constants treated as unknown | **trainable variables of the network** | $k_a$, $k_8$, $k_5$, $h_5$ (8 ODEs) and $h_{10}^{TP+}$, $h_{10}^{TP-}$, $h_2$ (34 ODEs) |
| Starting concentrations of a plasma sample | the initial condition | Table 5 for the 34-ODE model; for the 8-ODE model the paper gives only "all active factors are zero" and XIa = 0.3 nM, so II(0) has to be assumed |
| Measured or simulated curves | the data loss, Eq. (3) | 8 ODEs: 2000 synthetic points over 100 min. 34 ODEs: a simulated curve of 1801 points over 1800 s, of which the released code trains on 81, and 29 experimental thrombin points |
| The equations themselves | the residual loss, Eqs. (6) and (7) | the network's $d\mathbf{u}/dt$ from automatic differentiation minus $\mathbf{g}(\mathbf{u},t)$ |

## 4. Concept cards

Each card needs only the cards before it.

### Card 1: Mass action

**In plain words.** A reaction between two molecules happens when they meet. The chance of a meeting is proportional to how much of each is present. So the rate is a constant times the product of the two concentrations.

**Why it is here.** Many terms of the 34-ODE model are of this form, for example antithrombin trapping thrombin, $h_2[\mathrm{ATIII}][\mathrm{IIa}]$ in Eq. (B.15), and Xa binding TFPI in Eq. (B.32). In the 8-ODE model most terms are first order, $k[\mathrm{A}]$, and only the terms in which activated protein C destroys a factor are such products.

**The maths.**

$$
\frac{d[\mathrm{C}]}{dt} = k\,[\mathrm{A}]\,[\mathrm{B}]
$$

| Symbol | Meaning | Unit |
| --- | --- | --- |
| $[\mathrm{A}], [\mathrm{B}], [\mathrm{C}]$ | concentrations | nM |
| $k$ | rate constant of a two-body reaction | nM⁻¹ s⁻¹ (34-ODE model) or nM⁻¹ min⁻¹ (8-ODE model) |
| $t$ | time | s or min |

When one partner is in large excess it barely changes, and the law becomes first order, with a closed form:

$$
\frac{d[\mathrm{IIa}]}{dt} = -\big(h_2[\mathrm{ATIII}]\big)[\mathrm{IIa}]
\quad\Rightarrow\quad
[\mathrm{IIa}](t) = [\mathrm{IIa}](0)\,e^{-h_2[\mathrm{ATIII}]t}
$$

**Worked example.** With $h_2 = 1.79\times10^{-4}$ nM⁻¹ s⁻¹ and ATIII at 3400 nM, the first-order rate is 0.6086 s⁻¹ and thrombin's half-life from antithrombin alone is **1.14 s**. For comparison, the Hockin value of the same constant gives 28.7 s [[R16](#r16)], and Zarnitsina's $h_2 = 1.3$ min⁻¹ gives 32 s. **Interpretation:** Susree's fitted $h_2$ is the outlier of the three; in that model, thrombin sitting on platelets is not inhibited directly, which may be why the fit needs such a large value.

> **Common mistake.** Reading $k$ as a speed. It is a speed *per unit of each reactant*; at zero thrombin, a huge $h_2$ still gives zero inhibition.

### Card 2: Michaelis-Menten

**In plain words.** An enzyme can only work on one substrate molecule at a time. When substrate is plentiful, the enzyme is busy and the rate stops rising: it saturates.

**Why it is here.** Most enzymatic activation steps of the 34-ODE model have this form, for example thrombin activating factor V in Eq. (B.25). The exceptions, such as Xa acting directly on II and the activation of VII, are mass action. In the 8-ODE model, both prothrombin activation terms in Eq. (A.3) have it too.

**The maths.**

$$
v = \frac{k_\mathrm{cat}\,[\mathrm{E}]\,[\mathrm{S}]}{K_M + [\mathrm{S}]}
$$

| Symbol | Meaning | Unit |
| --- | --- | --- |
| $v$ | reaction rate | nM s⁻¹ |
| $k_\mathrm{cat}$ | turnover number: molecules converted per enzyme per unit time | s⁻¹ |
| $[\mathrm{E}]$ | enzyme concentration | nM |
| $[\mathrm{S}]$ | substrate concentration | nM |
| $K_M$ | Michaelis constant: substrate level at half the top speed | nM |

Two limits: for $[\mathrm{S}] \ll K_M$ this is mass action with constant $k_\mathrm{cat}/K_M$; for $[\mathrm{S}] \gg K_M$ the rate is $k_\mathrm{cat}[\mathrm{E}]$ whatever the substrate does. The 1913 work of Michaelis and Menten derived it from the concentration of the enzyme-substrate complex [[R29](#r29)].

**Worked example.** Thrombin activating factor V, with $k_5 = 0.233$ s⁻¹, $K_{5M} = 71.7$ nM and 10 nM thrombin: the top speed is 2.330 nM/s, and exactly half of it, 1.165 nM/s, is reached at $[\mathrm{S}] = 71.7$ nM. Raising V from 7170 to 71700 nM changes the rate by a factor of only 1.009.

> **Common mistake.** Treating $K_M$ as a binding affinity. It is the half-speed substrate level; a small $K_M$ means the enzyme saturates early, not that the complex is necessarily tight.

### Card 3: From a reaction scheme to an ODE system

**In plain words.** Each species gets one equation. Its right-hand side is the sum of everything that makes it, minus everything that consumes it. Nothing else.

**Why it is here.** This is Eq. (1) of the paper, and it is the object that goes into the loss.

**The maths.**

$$
\frac{d\mathbf{u}(t)}{dt} = \mathbf{g}(\mathbf{u}(t),t) = S\,\mathbf{r}(\mathbf{u}(t))
$$

| Symbol | Meaning | Unit |
| --- | --- | --- |
| $\mathbf{u}(t)$ | all species at time $t$: 8 entries for Zarnitsina, 34 for Susree | nM (scaled in the network, card 10) |
| $\mathbf{g}$ | right-hand side, Appendix A or B | nM per unit time |
| $S$ | stoichiometry matrix, species × reactions | dimensionless |
| $\mathbf{r}$ | the reaction rates of cards 1 and 2 | nM per unit time |

**The two models.** Zarnitsina has 8 equations (A.1 to A.8) with 22 constants, driven by a fixed XIa = 0.3 nM, and two quasi-stationary quantities, $Z$ for tenase and $W$ for prothrombinase:

$$
Z = \frac{k_{8,9}\,c_5c_1}{h_{8,9}+k_ac_7}, \qquad
W = \frac{k_{5,10}\,c_6c_2}{h_{5,10}+k_ac_7}
$$

These complexes are assumed to reach their equilibrium instantly, so they need no equation of their own. Susree has 34 equations (B.1 to B.34) with 55 constants, platelets, and 12 membrane-bound species [[R14](#r14)].

**Notes on the printed equations.** Appendix A names $c_5$ as VIIa in the text, but Figs. 3 and 4 label that panel VIIIa and Eq. (A.5) is the factor VIIIa balance, so VIIIa appears to be meant. The appendix also prints $k_a$ twice and lists $h_{11}$, which appears in no equation. In Appendix B, the platelet binding numbers $N_j$ have no printed values, and Eq. (B.27) writes $\mathrm{IIa}$ where (B.28) writes $\mathrm{IIa}^m$. The released MATLAB code settles both points.

**Worked example.** A three-species toy written twice, by hand and as $S\mathbf{r}$, gives identical results. With the inhibition switched off, II + IIa stays at 1400 nM throughout, because nothing leaves the system.

> **Common mistake.** Forgetting that a species appears in several equations. The term $h_2[\mathrm{ATIII}][\mathrm{IIa}]$ removes thrombin in (B.15) *and* consumes antithrombin in (B.34): one constant, two equations. The residual loss uses both.

### Card 4: Stiffness

**In plain words.** The system contains very fast and very slow processes at once. A simple explicit solver must take steps short enough for the fastest process, even long after that process has settled, which makes the run extremely long or unstable.

**Why it is here.** It explains why the reference data were made with `ode15s`, an implicit solver for stiff systems [[R14](#r14), [R30](#r30)]. The paper itself says only "variable order method". Stiffness is also the main reason for caution about a PINN (physics-informed neural network) on this problem: plain PINNs failed on both stiff reaction systems tested in [[R47](#r47)].

**The maths.** A rule of thumb calls a system stiff when

$$
\text{stiffness ratio} = \frac{\text{total simulated time}}{\text{shortest time scale}} \gtrsim 10^3
$$

and explicit Euler on $du/dt = -\lambda u$ is stable only while the step satisfies $\Delta t < 2/\lambda$ [[R47](#r47)].

| Symbol | Meaning | Unit |
| --- | --- | --- |
| $\lambda$ | fastest rate in the system | s⁻¹ |
| $\Delta t$ | solver step | s |

**Worked example.** The fastest process in Susree's model is factor V binding to activated platelets:

$$
k_5^{+} \times N_5 \times [\mathrm{AP}] = 0.057 \times 2700 \times 10 = 1539\ \mathrm{s}^{-1}
$$

where $N_5$ is the number of binding sites per platelet. The eigenvalues of the full model confirm it. Over 1800 s the ratio is 2.8 million, so the model is very stiff by this rule. In a two-equation toy with this rate, explicit Euler is stable with steps of 1.2 ms and diverges at 1.4 ms (limit 2/1539 s = 1.3 ms). To cross only the first 10 s, SciPy's implicit `BDF` needs 95 steps against 4668 for the explicit `RK45`.

> **Common mistake.** Assuming stiffness hurts a PINN the same way. A PINN takes no time steps at all; the risk is different, and in [[R47](#r47)] it appeared in a forward problem with no data. **Interpretation:** Coagulo-Net has dense data, so that result does not transfer directly.

### Card 5: Forward against inverse problem

**In plain words.** Forward: the constants are known, compute the curves. Inverse: the curves are measured, find the constants. The inverse direction is the paper's subject.

**Why it is here.** Fig. 3 is a forward test; Tables 2, 3 and 4 are inverse problems.

**The maths.** Forward: solve $d\mathbf{u}/dt = \mathbf{g}(\mathbf{u};\boldsymbol\theta)$ for $\mathbf{u}$. Inverse: given data $\hat{\mathbf{u}}(t_i)$, find

$$
\boldsymbol\theta^{*} = \arg\min_{\boldsymbol\theta} \sum_i \big|\mathbf{u}(t_i;\boldsymbol\theta) - \hat{\mathbf{u}}(t_i)\big|^2
$$

| Symbol | Meaning | Unit |
| --- | --- | --- |
| $\boldsymbol\theta$ | the unknown rate constants | depends on the constant |
| $\hat{\mathbf{u}}(t_i)$ | data at time $t_i$ | nM |
| $\mathbf{u}(t_i;\boldsymbol\theta)$ | model prediction with those constants | nM |

The classical way to solve this is to run the forward solver for trial constants and update by least squares, with log-parameters, many starting points and sensitivity equations [[R40](#r40), [R42](#r42)]. The PINN way ([card 13](#card-13-coagulo-net-as-a-whole)) never runs a solver.

**Worked example.** A decay starts at 100 nM with $k = 0.6087$ s⁻¹, and every point has noise of 5 nM. From 41 points between 0 and 10 s, least squares recovers $k$ with a median relative error of 0.029 over 200 noisy data sets. From 41 points between 20 and 30 s, the error is 0.678: the signal is then below 0.001 nM, buried in the noise.

> **Common mistake.** Believing the inverse problem is hard only because of optimisation. Often the data simply do not contain the answer ([card 12](#card-12-identifiability-structural-and-practical)).

### Card 6: The network as a function of time

**In plain words.** Coagulo-Net is a curve. It takes one number, the time, and returns all species at that time. There is no recurrence and no solver inside it; the weights set the shape of the curve.

**Why it is here.** It is the whole architecture: input $t$, three hidden layers of 100 tanh units, output 8 or 34 numbers.

**The maths.**

$$
\mathbf{u}_\mathrm{NN}(t) = W_4\tanh\!\big(W_3\tanh(W_2\tanh(W_1t+b_1)+b_2)+b_3\big)+b_4
$$

| Symbol | Meaning | Shape / unit |
| --- | --- | --- |
| $t$ | time, the only input | $(B,1)$ for a batch of $B$ time points, scaled ([card 10](#card-10-input-and-output-scaling)) |
| $W_1 \dots W_4$ | weights, trained | $(100,1)$, $(100,100)$, $(100,100)$, $(K,100)$ |
| $b_1 \dots b_4$ | biases, trained | 100, 100, 100, $K$ |
| $K$ | number of species, 8 or 34 | count |
| $\mathbf{u}_\mathrm{NN}$ | predicted concentrations | $(B,K)$, scaled |

The activation is tanh because it is smooth, which matters since the residual needs its derivative.

**Worked example.** A 3 × 20 tanh network is fitted to a two-species toy with the data loss alone. The loss falls from $4.5\times10^{-1}$ to $1.2\times10^{-5}$ in 1500 Adam steps, and the largest error on the grid is 0.0156. At $t = 0.5050$, a time between two training points, the network returns 0.3616 / 0.6396 against the exact 0.3642 / 0.6358.

> **Common mistake.** Expecting the network to extrapolate. Outside the training window it is unconstrained. The released code uses **no data before 200 s** for the synthetic species, none before 129 s for thrombin, and no initial-condition term. With that code and data, the early part of a network curve, as in Fig. 8, is therefore extrapolation. The published Fig. 8 does show a point at (0, 0) that is not in the released file, so that run may have had data there. Fig. 7 is a solver run and is not affected.

### Card 7: Automatic differentiation

**In plain words.** The derivative $du/dt$ is computed by applying the chain rule to the program that computed $u$, not by taking small differences. It is exact to machine precision.

**Why it is here.** The residual needs $du/dt$. The released code gets it with a forward-mode trick built from two backward passes.

**The maths.** For $u = f_n \circ \cdots \circ f_1(t)$,

$$
\frac{du}{dt} = f_n' \cdot f_{n-1}' \cdots f_1'
$$

each factor being known in closed form. Nothing is approximated, so there is no truncation error and no step size to choose [[R35](#r35)].

**Worked example.** For $u(t) = e^{-2t}\sin(5t)$, autodiff matches the hand-written derivative to $2.4\times10^{-7}$ (float32). A central finite difference at the same point first improves and then gets *worse* as the step $h$ shrinks, because rounding takes over:

| Step $h$ | $10^{-3}$ (best) | $10^{-5}$ | $10^{-9}$ |
| --- | --- | --- | --- |
| Error | $2.1\times10^{-5}$ | $2.2\times10^{-3}$ | $9.0\times10^{-1}$ |

The derivative is itself differentiable with respect to the parameters, which is what lets the residual train the weights.

> **Common mistake.** With a $K$-column output, one call of `autograd.grad` with `grad_outputs=ones` returns the derivative of the **sum** of the columns, not a column-wise derivative. The effect is easy to miss: in the toy of card 13 it made the inferred constant drift to zero while the loss looked healthy. Take one column at a time, or use the forward-mode trick.

### Card 8: The ODE residual

**In plain words.** Put the network's own curve into the differential equation. If the curve obeys the equation, the two sides cancel and the result is zero. What is left over is the residual: a measure of disobedience that needs no solver and no data.

**Why it is here.** It is Eqs. (6) and (7), the physics half of the loss.

**The maths.**

$$
f(t) := \frac{d\mathbf{u}(t)}{dt} - \mathbf{g}(\mathbf{u}(t),t), \qquad
\mathcal{L}_r = \frac{1}{N_{ODE}}\sum_{i=1}^{N_{ODE}} |f(t_i)|^2
$$

| Symbol | Meaning | Unit |
| --- | --- | --- |
| $f(t)$ | residual | scaled concentration per unit time |
| $N_{ODE}$ | defined in the paper as the number of equations that contain a parameter to be estimated; Eq. (6) also uses it as the number of time points, so the definition is ambiguous | count |
| $t_i$ | collocation points, where the residual is evaluated | scaled time |

**Which equations.** Only those containing an unknown. For the 34-ODE model that is five of thirty-four: Xa, IIa, TFPI, Xa:TFPI and ATIII, i.e. Eqs. (B.11), (B.15), (B.32), (B.33) and (B.34).

**Worked example.** Take $du/dt = -ku$ with true $k = 0.6087$:

| Curve | Constant | $\mathcal{L}_r$ |
| --- | --- | --- |
| true solution | true $k$ | 0 (to float precision) |
| true solution | $k$ 50 % too large | $1.55\times10^{-2}$ |
| wrong curve | true $k$ | $3.04\times10^{-2}$ |

Scanning $k$ from 0.2 to 1.0 puts the minimum at 0.61. That minimum is the signal that trains the unknown constants.

> **Common mistake.** Thinking a small residual means a correct solution. The residual is zero for *any* solution of the equation, including one with the wrong initial condition. That is why the paper's Eq. (4) adds an initial-condition term, which the released code does not include.

### Card 9: The combined loss and its weights

**In plain words.** One number is minimised: the data mismatch plus the equation residual, each with a weight. The weights decide which of the two the optimiser really listens to.

**Why it is here.** It is Eqs. (2) to (6), the heart of the method.

**The maths, as printed in the paper.**

$$
\mathcal{L} = w_{data}\,\mathcal{L}_{data} + w_{ODE}\,\mathcal{L}_{ODE}, \qquad
\mathcal{L}_{ODE} = w_0\,\mathcal{L}_0 + w_r\,\mathcal{L}_r
$$

$$
\mathcal{L}_{data} = \frac{1}{N_{data}}\sum_{i=1}^{N_{data}} |\mathbf{u}(t_i)-\hat{\mathbf{u}}(t_i)|^2, \qquad
\mathcal{L}_0 = \frac{1}{N_0}\sum_{i=1}^{N_0} |u_i(t_0)-\hat{u}_i(t_0)|^2
$$

| Symbol | Meaning | Value / unit |
| --- | --- | --- |
| $w_{data}$ | weight of the data loss | 1.0, dimensionless |
| $w_{ODE}$ | weight of the physics loss | $10^{-5}$, dimensionless |
| $w_0, w_r$ | weights inside the physics loss | **not stated in the paper** |
| $N_{data}$ | number of labelled time points | count |
| $N_0$ | number of species whose initial condition is known | count |
| $\hat{\mathbf{u}}$ | label data, synthetic or experimental | scaled concentration |

**The released code** uses `loss = loss_u + eps * loss_f`, which differs from the printed objective in four ways:

| Item | Paper | Released code |
| --- | --- | --- |
| Species in the data loss | "All the state variables" | 12 of 34 |
| Initial-condition term | present, Eq. (4) | absent, and no data near $t=0$ |
| Physics weight | $w_{ODE}=10^{-5}$ for every equation | `eps` × a per-equation weight. Synthetic run: $10^{-12}$ (Xa, IIa) and $10^{-7}$ (TFPI, Xa:TFPI, ATIII). Mixed run: $10^{-14}$ (Xa, IIa) and $10^{-9}$ to $10^{-5}$ (the others) |
| Experimental data weight | twice the synthetic one | every data term has weight 1 |

**The residual has a unit.** In the released code, time is divided by 1800 s, so every squared residual is $1800^2 = 3.24\times10^6$ times what it would be in seconds. The paper does not state the time unit of its residual, so its $w_{ODE}=10^{-5}$ cannot be compared directly with the numbers in the code.

**Worked example.** At initialisation on a toy decay, the residual term has a gradient norm 9.8 times the data term's; multiplied by $w_{ODE}=10^{-5}$ it contributes $9.8\times10^{-5}$ of the data gradient. The same curve with the same error gives $\mathcal{L}_r = 1.824\times10^{-9}$ in seconds and $5.911\times10^{-3}$ in units of 1800 s, a factor of $3.24\times10^6$.

> **Common mistake.** Comparing weights between papers or runs. A weight means nothing without the size of its term and the units in it; [[R34](#r34)] recommends choosing weights so the terms have the same order of magnitude, and training on data alone first.

### Card 10: Input and output scaling

**In plain words.** Concentrations in this model run from 0.00007 nM to 7000 nM, and time to 1800 s. A tanh unit saturates for inputs beyond about ±2, so raw numbers must be divided down before they reach the network.

**Why it is here.** The paper scales every factor by its magnitude, aiming for a range of 0 to 10. The released code divides each species by a reference concentration (`NDM`) and a hand-chosen `scale` vector, and time by `TIM` = 1800 s. After the first 200 points, the scaled maxima lie below 2.

**The maths.**

$$
\tilde t = \frac{t}{T}, \qquad \tilde u_j = \frac{u_j}{s_j}, \qquad
\frac{d\tilde u_j}{d\tilde t} = \frac{T}{s_j}\,g_j(\mathbf{u},t)
$$

| Symbol | Meaning | Unit |
| --- | --- | --- |
| $T$ | time scale, 1800 s in the released code | s |
| $s_j$ | scale of species $j$; in the released code, `NDM[j] × scale[j]` | nM |
| $\tilde t, \tilde u_j$ | scaled time and concentration | dimensionless |

The factor $T/s_j$ is exactly what appears in the residual of the released code.

**Worked example.** The same network and the same 1500 steps on a thrombin-shaped bump: with raw seconds and nM the relative error is 0.930; with $t/1800$ and $u/100$ it is 0.023, 40 times better. With time in seconds, 98 % of the first layer's tanh outputs sit beyond ±0.99, against 0 % after scaling.

> **Common mistake.** Scaling the data but not the equation. If $u_j$ is divided by $s_j$ and $t$ by $T$, every term of $g_j$ must be rescaled by $T/s_j$, or the residual is simply a different equation.

### Card 11: Log-parameters and Adam

**In plain words.** Rate constants are positive and span many orders of magnitude. Training their logarithm keeps them positive and makes one step mean a relative change (at most about 0.1 % here) rather than a fixed absolute amount.

**Why it is here.** The paper says only that the unknown constants are trainable variables. The released code trains $\log\theta$ and exponentiates, starting each from 0, i.e. $\theta = 1.0$.

**The maths.** With $\theta = e^p$, the optimiser works on $p$. Adam's update is

$$
p \leftarrow p - \alpha\,\frac{\hat m}{\sqrt{\hat v}+\varepsilon}
$$

| Symbol | Meaning | Value |
| --- | --- | --- |
| $\alpha$ | learning rate | 0.001 |
| $\hat m, \hat v$ | bias-corrected running means of the gradient and its square | computed during training |
| $\varepsilon$ | guard against division by zero | $10^{-8}$ [[R36](#r36)] |

Because $\hat m/\sqrt{\hat v}$ is of order 1, each step moves $p$ by at most about $\alpha$ [[R36](#r36)].

**Worked example.** The distance to cover for $h_{10}^{TP-}$ is $|\ln 1 - \ln(5.293\times10^{-8})| = 16.75$, so at $\alpha = 0.001$ reaching it from the starting value needs **at least about 16,754 steps**, even with a perfect gradient. In a decay-fitting toy, the linear parameterisation passes through $-3.84\times10^{-4}$ (a negative rate constant, physically meaningless) while the log form stays positive. The log form is also *slower* there, with a relative error still at 12.6 after 3000 steps. **Interpretation:** log-parameters buy positivity and scale-invariant steps, not speed. The published evidence for log scale is about classical least-squares fitting on 20 benchmark ODE models [[R41](#r41)], not about PINNs.

> **Common mistake.** Reporting the error of a constant on a linear scale when it was trained on a log scale. The $h_{10}^{TP-}$ row of the paper illustrates the difficulty: a relative error of 84.8 is reported, then replaced by an absolute error.

### Card 12: Identifiability, structural and practical

**In plain words.** Two different questions. Structural: *could* perfect, noise-free data pin this constant down? Practical: do *these* data pin it down?

**Why it is here.** The paper runs a structural analysis of the 8-ODE model with the Julia package `StructuralIdentifiability` before inferring anything, and reports that with all eight species available, all 22 parameters are identifiable. It reports no practical identifiability analysis, a step that a published workflow sharing an author with the paper recommends [[R34](#r34)].

**The maths.** Structural: $\boldsymbol\theta$ is identifiable if

$$
\mathbf{y}(t;\boldsymbol\theta_1) = \mathbf{y}(t;\boldsymbol\theta_2)\ \text{ for all } t
\quad\Rightarrow\quad \boldsymbol\theta_1 = \boldsymbol\theta_2
$$

where $\mathbf{y}$ is what is *observed*, not the full state [[R37](#r37), [R38](#r38)]. Practical identifiability is read from the profile likelihood: a parameter whose confidence interval is unbounded is not practically identifiable [[R33](#r33), [R37](#r37)].

**Worked example, structural.** For $dx/dt = -(k_1k_2)x$ with only $x$ observed, the pairs (2.0, 0.5) and (4.0, 0.25) give identical curves. No amount of data on $x$ separates them.

**Worked example, practical.** With $h_{10}^{TP-} = 5.293\times10^{-8}$ s⁻¹, after 1800 s the Xa:TFPI complex has lost only a fraction $9.53\times10^{-5}$ of itself, and the curve differs from the one with $h_{10}^{TP-} = 0$ by at most that amount. At the *measured* rate of the same complex, $3.6\times10^{-4}$ s⁻¹ [[R16](#r16)], 47.7 % would be released.

**The same test on the full model.** The full 34-ODE model was solved again with only this constant changed. The table gives the largest relative $L_2$ change (size of the difference divided by size of the curve) among the 12 fitted species. For scale, the solver used for this check and the MATLAB data stored in the released code differ by up to $1.5\times10^{-3}$.

| $h_{10}^{TP-}$ (s⁻¹) | Change from the curves with $5.293\times10^{-8}$ | Visible? |
| --- | --- | --- |
| 0 | $4.4\times10^{-6}$ | no |
| $4.54\times10^{-6}$, inferred in Table 3 | $3.7\times10^{-4}$ | no, below the solver difference |
| $1.96\times10^{-4}$, inferred in Table 4 | $1.6\times10^{-2}$ | yes, about 10 times the solver difference |

**The synthetic data therefore give only an upper bound for this constant.** They cannot tell $5.293\times10^{-8}$ from zero, or from the Table 3 value, which explains the large relative error in Table 3. This does **not** explain Table 4: that value changes the synthetic curves visibly, so the cause must lie elsewhere, for example in the mixed data or in the small physics weights. That question is still open.

> **Common mistake.** Reading Table 1 of the paper as a guarantee. Structural identifiability does not imply practical identifiability [[R33](#r33)], and Table 1 covers only the 8-ODE model.

### Card 13: Coagulo-Net as a whole

**In plain words.** Train a network $\mathbf{u}(t)$ so that it (a) passes through the data and (b) obeys the coagulation ODEs, and let the unknown rate constants be trained at the same time as the weights. What comes out is a curve *and* a set of constants.

**Why it is here.** This is the paper's contribution: the coagulation models are built into the loss function of a neural network, with the unknown constants as trainable variables. The idea of a PINN, including the inverse version, comes from Raissi et al. [[R31](#r31), [R32](#r32)]; applying it to biological ODEs with scaling layers comes from Yazdani et al. [[R33](#r33)]. **What is new here is the application to coagulation models and the mixed synthetic-plus-experimental training.**

**The maths.** Everything above, assembled:

$$
\begin{aligned}
\min_{\boldsymbol W,\boldsymbol\theta}\quad
& w_{data}\,\underbrace{\frac{1}{N_{data}}\sum_i\big|\mathbf{u}_{\boldsymbol W}(t_i)-\hat{\mathbf{u}}(t_i)\big|^2}_{\text{data, card 6}} \\[0.6em]
+\ & w_{ODE}\,\underbrace{\frac{1}{N_{ODE}}\sum_i\Big|\tfrac{d}{dt}\mathbf{u}_{\boldsymbol W}(t_i)-\mathbf{g}(\mathbf{u}_{\boldsymbol W}(t_i);\boldsymbol\theta)\Big|^2}_{\text{physics, cards 7 and 8}}
\end{aligned}
$$

| Item | Setting |
| --- | --- |
| $\boldsymbol W$, network weights | three hidden layers of 100 tanh units, output 8 or 34 |
| $\boldsymbol\theta$, unknown constants | 4 (8 ODEs) or 3 (34 ODEs), trained as $\log\boldsymbol\theta$ in the released code |
| Training | learning rate 0.001, 500,000 epochs, the lowest-total-loss checkpoint is kept; the optimiser is not named in the paper, the released code uses Adam |
| Cost | 2212 s (8 ODEs) and 4597 s (34 ODEs), hardware not stated |

**What the paper reports.**

- Four Zarnitsina constants with relative errors from 0.00012 to 0.05501.
- Errors that grow with data sparsity up to 75 % and with noise up to 20 %, over ten repeats. At 20 % noise the error of $h_5$ has a median near 0.6 and reaches about 3.9.
- Two of three Susree constants recovered to 0.4 % and 0.09 %.
- A mixed-data run whose network curve follows the 29 experimental thrombin points better than the mechanistic model does.

**Worked example.** A two-species toy with an unknown rate, trained in exactly this shape. With $w_{ODE}=1$ the inferred $k$ is 0.39998 against a true 0.4. With the paper's $w_{ODE}=10^{-5}$ it is 0.39690, a relative error of 0.0077, roughly 100 times larger in this single run, although both networks fit the curves. These weights do not carry over to the paper's scaling ([card 9](#card-9-the-combined-loss-and-its-weights)).

> **Common mistake.** Reading a good curve as a good model. The network can satisfy the data while the constants drift, and a weighted sum of losses tends to favour the data term and so fit noise in inverse problems [[R48](#r48)].

### Reproducibility notes

These observations come from comparing the paper with its released code and from solving the 34-ODE model again independently. They help to read the results in context.

1. **Scope of the released code.** The repository contains the 34-ODE model. The 8-ODE code and data are not included, so the 8-ODE results have to be rebuilt from Appendix A.
2. **Stored outputs.** The outputs saved in the released notebooks differ from the published Tables 3 and 4, and `SFinCon2.m` holds a third set of values.
3. **Inferred constants in the ODE model.** Putting the Table 4 constants back into the ODEs does not improve the fit to the experiment: the RMSE is 100.3 nM, against 98.2 nM with the original constants. In Fig. 8 it is the *network* curve that follows the points, not the ODE model with the new constants.
4. **Nature of the reference values.** The reference values of the three Susree constants are not direct measurements: Susree and Anand fitted these three to thrombin data [[R14](#r14)]. Tables 3 and 4 therefore test whether Coagulo-Net recovers an earlier fit, not whether the constants are biologically right. The fitted values are far from others in the literature: Xa binds TFPI about 4,900 times faster, and lets go about 6,800 times slower, than in experiments; antithrombin inhibits thrombin about 25 times faster than in the Hockin model [[R16](#r16)].

## 5. One patient, step by step

> The person is fictional. The curve values below were computed from the data shipped with the released code. Nothing in this section is a prediction made by a trained Coagulo-Net.

**The patient.** A 54-year-old man, four weeks after an unprovoked deep vein thrombosis, is being considered for stopping anticoagulation. His haematologist wants to know whether his thrombin generation is high enough to argue for continuing.

**Raw measurement.** A thrombin generation assay on platelet-poor plasma: tissue factor plus phospholipids start the reaction, thrombin cuts a fluorogenic substrate, and the calibrated signal gives thrombin in nM against time [[R6](#r6), [R8](#r8)].

**What a curve of this kind looks like.** In place of a patient's curve, the table shows the curve the paper works with: the Susree simulation of case 3 and the 29 experimental points, both at 25 pM tissue factor in synthetic plasma [[R14](#r14)].

| Curve | Lag time (min) | Peak (nM) | Time to peak (min) | ETP (nM·min) |
| --- | --- | --- | --- | --- |
| Susree model, $\mathrm{IIa} + \mathrm{IIa}^m$ | 2.0 | 584.1 | 4.3 | 1728.6 |
| Susree model, $\mathrm{IIa}^m$ only | 2.0 | 567.4 | 4.3 | 1679.2 |
| Experiment, 29 points | 2.2 | 567.2 | 4.8 | 1349.5 |

The experimental file starts at 129 s, already above the threshold used here, so its lag time is an upper bound, and its ETP covers only 129 to 691 s. "Lag time" here means the first time above 2 % of the peak, which is not the assay's definition.

**Preprocessing in the released code.** Divide each species by a reference concentration and a hand-chosen scale; divide time by 1800 s; discard the first 200 of 1801 points and keep every 20th of the rest, leaving 81 points. This removes the whole initiation phase.

**Model input and output.** Input: one number, the scaled time. Output: 34 scaled concentrations, plus three trainable constants, $h_{10}^{TP+}$, $h_{10}^{TP-}$ and $h_2$.

**What a clinician would do with it.** Compare the four numbers with a reference range measured in the *same* laboratory with the *same* reagents, because they differ between laboratories [[R9](#r9)]. For orientation, at 1 pM tissue factor the ELSA-Brasil 2.5 to 97.5 % interval is a peak of 103 to 398 nM and an ETP of 1135 to 2518 nM·min [[R9](#r9)]. In the cohort study of 914 patients after a first venous thrombosis, a thrombin generation below 400 nM marked a group with about a 60 % lower relative risk of recurrence [[R12](#r12)].

**Caveats.**

- The numbers in the table come from synthetic plasma at 25 pM tissue factor, 5 to 25 times a clinical dose. They are **not** comparable with the patient ranges quoted next to them.
- The paper names its own limitation: initial concentrations are held constant, although they could vary between patients. There is no uncertainty quantification.
- In a patient, usually only thrombin is measured. Coagulo-Net's good results use 8 of 8 or 12 of 34 species as data. **Interpretation**, drawn from [[R50](#r50), [R53](#r53)]: the clinical case is far harder.
- No current model predicted thrombin generation across 348 healthy people [[R51](#r51)].

## 6. Limits

**What the method cannot do.**

- It cannot create information that the data do not hold; $h_{10}^{TP-}$ is the clear case ([card 12](#card-12-identifiability-structural-and-practical)). Parameter estimation from a thrombin curve is useful with fewer than five free parameters [[R50](#r50)].
- It gives no uncertainty. Tables 2 to 4 are single runs with no stated seed or spread; only Figs. 5 and 6 have ten repeats. The paper suggests Bayesian PINNs as future work.
- Its solution satisfies the ODE only approximately, unlike a forward solver, which satisfies it by construction [[R40](#r40)].
- The paper does not include a comparison against conventional estimation methods, and no published comparison of PINNs and least squares on a coagulation model was found for this note.

**What the literature reports.**

- *Stiffness:* plain PINNs failed on both stiff chemical systems tested (ROBER, POLLU), and adaptive weights did not rescue one of them; removing the fast species by a quasi-steady-state assumption worked [[R47](#r47)]. Zarnitsina's $Z$ and $W$ are exactly such quasi-steady-state terms.
- *Loss imbalance:* gradients of the different loss terms can differ greatly in size, so one term dominates [[R43](#r43)], and the terms converge at different speeds [[R44](#r44)].
- *Spectral bias:* networks learn slow variation first and sharp features last [[R44](#r44), [R45](#r45)]. The thrombin peak is narrow, so this is plausibly relevant, but no test of it on this model was found.
- *Hard optimisation:* the physics term can make the loss much harder to minimise even when the network is large enough [[R46](#r46)].
- *Cost:* on a linear two-compartment drug model with a closed-form solution, a PINN and nonlinear least squares were equally accurate, and the PINN took about 6000 times longer [[R49](#r49)]. This is a small problem.
- *Coagulation models in particular:* parameters are "sloppy", meaning that good fits leave single constants poorly constrained [[R39](#r39)]. On the Hockin model, predicted peaks were within 6 to 7 % while single constants were wrong by up to a factor of 5, with the thrombin-antithrombin rate recovered within 2 % [[R54](#r54)]. That last detail matches the paper, where $h_2$ is the best-recovered constant in Table 3 (in Table 4 it is $h_{10}^{TP+}$).

## 7. Glossary

| Term | Meaning |
| --- | --- |
| **Zymogen** | the inactive precursor of an enzyme, e.g. factor X, which becomes Xa |
| **Tenase** | the complex VIIIa:IXa on a platelet membrane; it activates factor X |
| **Prothrombinase** | the complex Va:Xa on a platelet membrane; it turns prothrombin into thrombin, about $10^5$ times faster than Xa alone [[R20](#r20)] |
| **Extrinsic / intrinsic pathway** | the two classical entry points of the cascade: tissue factor (extrinsic, Susree) and factor XIa (intrinsic, Zarnitsina) |
| **Thrombin generation assay (TGA)** | the measurement of thrombin in nM over time in clotting plasma [[R6](#r6), [R8](#r8)] |
| **ETP** | endogenous thrombin potential, the area under the thrombin curve [[R8](#r8)] |
| **Mass action** | rate = constant × product of reactant concentrations |
| **Michaelis-Menten** | saturating enzyme rate law, $k_\mathrm{cat}[\mathrm{E}][\mathrm{S}]/(K_M+[\mathrm{S}])$ |
| **Quasi-steady state** | a species assumed to reach equilibrium instantly, so it is given by a formula instead of an equation (Zarnitsina's $Z$ and $W$) |
| **Stiff system** | fast and slow processes together; explicit solvers need tiny steps [[R47](#r47)] |
| **Forward problem** | constants known, compute the curves |
| **Inverse problem** | curves known, find the constants |
| **PINN** | physics-informed neural network: a network trained on data plus the residual of a differential equation [[R31](#r31), [R32](#r32)] |
| **Collocation point** | a time at which the residual is evaluated |
| **Residual** | $f = d\mathbf{u}/dt - \mathbf{g}(\mathbf{u},t)$, how far a curve is from obeying the equation |
| **Automatic differentiation** | exact derivatives obtained by applying the chain rule to the program [[R35](#r35)] |
| **Adam** | optimiser that scales each step by running averages of the gradient and its square [[R36](#r36)] |
| **Structural identifiability** | could perfect data determine the parameter? [[R37](#r37), [R38](#r38)] |
| **Practical identifiability** | do the actual data determine it? [[R33](#r33), [R37](#r37)] |
| **Sloppy model** | a model whose good fits leave individual parameters poorly constrained [[R39](#r39)] |
| **Epoch** | here, one full-batch optimiser step; the paper trains 500,000 of them |

## 8. References

**The paper:** Qian et al., Coagulo-Net, *Neural Networks* 180 (2024) 106732, [10.1016/j.neunet.2024.106732](https://doi.org/10.1016/j.neunet.2024.106732).

| | Reference | Link | Consulted |
| --- | --- | --- | --- |
| <span id="r1">R1</span> | Palta et al. 2014, Overview of the coagulation system | [10.4103/0019-5049.144643](https://doi.org/10.4103/0019-5049.144643) | full text |
| <span id="r2">R2</span> | Hoffman et al. 2001, A cell-based model of hemostasis | [10.1055/s-0037-1615947](https://doi.org/10.1055/s-0037-1615947) | abstract |
| <span id="r3">R3</span> | Smith et al. 2015, How it all starts: initiation of the clotting cascade | [10.3109/10409238.2015.1050550](https://doi.org/10.3109/10409238.2015.1050550) | full text |
| <span id="r4">R4</span> | Wendelboe et al. 2016, Global burden of thrombosis | [PMID 27126645](https://pubmed.ncbi.nlm.nih.gov/27126645/) | abstract |
| <span id="r5">R5</span> | Chernyi et al. 2024, Recent advances in gene therapy for hemophilia | [10.3390/biom14070854](https://doi.org/10.3390/biom14070854) | full text |
| <span id="r6">R6</span> | Hemker et al. 2003, Calibrated automated thrombin generation measurement | [10.1159/000071636](https://doi.org/10.1159/000071636) | abstract |
| <span id="r7">R7</span> | Tripodi 2016, Thrombin generation assay in the clinical laboratory | [10.1373/clinchem.2015.248625](https://doi.org/10.1373/clinchem.2015.248625) | abstract |
| <span id="r8">R8</span> | Depasse et al. 2021, Thrombin generation assays, a review | [10.1111/jth.15529](https://doi.org/10.1111/jth.15529) | full text |
| <span id="r9">R9</span> | Rios et al. 2022, Reference intervals of the thrombin generation test (ELSA-Brasil) | [10.1590/1516-3180.2021.0425.r1.07102021](https://doi.org/10.1590/1516-3180.2021.0425.r1.07102021) | full text |
| <span id="r10">R10</span> | Olga et al. 2024, Reference intervals and biological variation in TGT | [10.1111/ijlh.14205](https://doi.org/10.1111/ijlh.14205) | abstract |
| <span id="r11">R11</span> | Livnat et al. 2020, Thrombin generation in haemophilia with inhibitors | [10.1016/j.bcmd.2020.102416](https://doi.org/10.1016/j.bcmd.2020.102416) | abstract |
| <span id="r12">R12</span> | Hron et al. 2006, Thrombin generation and recurrent VTE | [10.1001/jama.296.4.397](https://doi.org/10.1001/jama.296.4.397) | abstract |
| <span id="r13">R13</span> | Zarnitsina et al. 1996, Intrinsic pathway model I | [10.1016/s0049-3848(96)00182-x](https://doi.org/10.1016/s0049-3848%2896%2900182-x) | abstract |
| <span id="r14">R14</span> | Susree & Anand 2017, In vitro coagulation model | [10.1007/s12046-017-0602-3](https://doi.org/10.1007/s12046-017-0602-3) | full text |
| <span id="r15">R15</span> | Hockin et al. 2002, Stoichiometric regulation of blood coagulation | [10.1074/jbc.m201173200](https://doi.org/10.1074/jbc.m201173200) | abstract |
| <span id="r16">R16</span> | Chatterjee et al. 2010, Systems biology of coagulation initiation | [10.1371/journal.pcbi.1000950](https://doi.org/10.1371/journal.pcbi.1000950) | full text |
| <span id="r17">R17</span> | Emsley et al. 2010, Structure and function of factor XI | [10.1182/blood-2009-09-199182](https://doi.org/10.1182/blood-2009-09-199182) | abstract |
| <span id="r18">R18</span> | Morrissey et al. 1993, Quantitation of activated factor VII | [PMID 8427965](https://pubmed.ncbi.nlm.nih.gov/8427965/) | abstract |
| <span id="r19">R19</span> | Butenas 2012, Tissue factor structure and function | [10.6064/2012/964862](https://doi.org/10.6064/2012/964862) | full text |
| <span id="r20">R20</span> | Krishnaswamy 2013, The transition of prothrombin to thrombin | [10.1111/jth.12217](https://doi.org/10.1111/jth.12217) | full text |
| <span id="r21">R21</span> | Weisel et al. 2017, Fibrin formation, structure and properties | [10.1007/978-3-319-49674-0_13](https://doi.org/10.1007/978-3-319-49674-0_13) | full text |
| <span id="r22">R22</span> | Wood et al. 2014, Biology of tissue factor pathway inhibitor | [10.1182/blood-2013-11-512764](https://doi.org/10.1182/blood-2013-11-512764) | abstract |
| <span id="r23">R23</span> | Rezaie et al. 2020, Anticoagulant and signaling functions of antithrombin | [10.1111/jth.15052](https://doi.org/10.1111/jth.15052) | full text |
| <span id="r24">R24</span> | Griffin et al. 2015, Activated protein C | [10.1182/blood-2015-02-355974](https://doi.org/10.1182/blood-2015-02-355974) | abstract |
| <span id="r25">R25</span> | Lima et al. 2009, ABO alleles and factor V Leiden in a Brazilian population | [10.1590/s1415-47572009000200010](https://doi.org/10.1590/s1415-47572009000200010) | abstract |
| <span id="r26">R26</span> | Khairetdinova et al. 2026, Engineered factor VIII | [10.3390/ijms27219928](https://doi.org/10.3390/ijms27219928) | full text |
| <span id="r27">R27</span> | Heemskerk et al. 2013, Platelet-based coagulation | [10.1111/jth.12045](https://doi.org/10.1111/jth.12045) | abstract |
| <span id="r28">R28</span> | Butenas et al. 1999, "Normal" thrombin generation | [PMID 10498586](https://pubmed.ncbi.nlm.nih.gov/10498586/) | abstract |
| <span id="r29">R29</span> | Michaelis et al. 2011, Translation of the 1913 Michaelis-Menten paper | [10.1021/bi201284u](https://doi.org/10.1021/bi201284u) | abstract |
| <span id="r30">R30</span> | Shampine et al. 1997, The MATLAB ODE suite | [10.1137/s1064827594276424](https://doi.org/10.1137/s1064827594276424) | abstract |
| <span id="r31">R31</span> | Raissi et al. 2017, Physics-informed deep learning I | [10.48550/arXiv.1711.10561](https://doi.org/10.48550/arXiv.1711.10561) | abstract (preprint) |
| <span id="r32">R32</span> | Raissi et al. 2017, Physics-informed deep learning II | [10.48550/arXiv.1711.10566](https://doi.org/10.48550/arXiv.1711.10566) | full text (preprint) |
| <span id="r33">R33</span> | Yazdani et al. 2020, Systems-biology-informed deep learning | [10.1371/journal.pcbi.1007575](https://doi.org/10.1371/journal.pcbi.1007575) | full text |
| <span id="r34">R34</span> | Daneker et al. 2022, Identifiability analysis and parameter identification | [10.48550/arXiv.2202.01723](https://doi.org/10.48550/arXiv.2202.01723) | full text (preprint) |
| <span id="r35">R35</span> | Baydin et al. 2015, Automatic differentiation in machine learning | [10.48550/arXiv.1502.05767](https://doi.org/10.48550/arXiv.1502.05767) | full text (preprint) |
| <span id="r36">R36</span> | Kingma et al. 2014, Adam | [10.48550/arXiv.1412.6980](https://doi.org/10.48550/arXiv.1412.6980) | full text (preprint) |
| <span id="r37">R37</span> | Raue et al. 2009, Structural and practical identifiability | [10.1093/bioinformatics/btp358](https://doi.org/10.1093/bioinformatics/btp358) | abstract |
| <span id="r38">R38</span> | Dong et al. 2023, Differential elimination for dynamical models | [10.1137/22m1469067](https://doi.org/10.1137/22m1469067) | abstract |
| <span id="r39">R39</span> | Gutenkunst et al. 2007, Universally sloppy parameter sensitivities | [10.1371/journal.pcbi.0030189](https://doi.org/10.1371/journal.pcbi.0030189) | full text |
| <span id="r40">R40</span> | Raue et al. 2013, Lessons learned from quantitative dynamical modeling | [10.1371/journal.pone.0074335](https://doi.org/10.1371/journal.pone.0074335) | full text |
| <span id="r41">R41</span> | Hass et al. 2019, Benchmark problems for dynamic modeling | [10.1093/bioinformatics/btz020](https://doi.org/10.1093/bioinformatics/btz020) | full text |
| <span id="r42">R42</span> | Villaverde et al. 2019, Benchmarking optimization methods | [10.1093/bioinformatics/bty736](https://doi.org/10.1093/bioinformatics/bty736) | full text |
| <span id="r43">R43</span> | Wang et al. 2020, Gradient pathologies in PINNs | [10.48550/arXiv.2001.04536](https://doi.org/10.48550/arXiv.2001.04536) | full text (preprint) |
| <span id="r44">R44</span> | Wang et al. 2020, When and why PINNs fail to train | [10.48550/arXiv.2007.14527](https://doi.org/10.48550/arXiv.2007.14527) | full text (preprint) |
| <span id="r45">R45</span> | Rahaman et al. 2018, On the spectral bias of neural networks | [10.48550/arXiv.1806.08734](https://doi.org/10.48550/arXiv.1806.08734) | full text (preprint) |
| <span id="r46">R46</span> | Krishnapriyan et al. 2021, Possible failure modes in PINNs | [10.48550/arXiv.2109.01050](https://doi.org/10.48550/arXiv.2109.01050) | abstract (preprint) |
| <span id="r47">R47</span> | Ji et al. 2020, Stiff-PINN | [10.48550/arXiv.2011.04520](https://doi.org/10.48550/arXiv.2011.04520) | full text (preprint) |
| <span id="r48">R48</span> | Almanstötter et al. 2025, PINNverse | [10.48550/arXiv.2504.05248](https://doi.org/10.48550/arXiv.2504.05248) | full text (preprint) |
| <span id="r49">R49</span> | Bisht et al. 2026, PINNs for chemotherapy pharmacokinetics | [10.48550/arXiv.2606.12658](https://doi.org/10.48550/arXiv.2606.12658) | full text (preprint) |
| <span id="r50">R50</span> | Wagenvoord et al. 2006, The limits of simulation of the clotting system | [10.1111/j.1538-7836.2006.01967.x](https://doi.org/10.1111/j.1538-7836.2006.01967.x) | abstract |
| <span id="r51">R51</span> | Owen et al. 2024, Mathematical models of coagulation, are we there yet? | [10.1016/j.jtha.2024.03.009](https://doi.org/10.1016/j.jtha.2024.03.009) | abstract |
| <span id="r52">R52</span> | Danforth et al. 2009, The impact of uncertainty in a blood coagulation model | [10.1093/imammb/dqp011](https://doi.org/10.1093/imammb/dqp011) | abstract |
| <span id="r53">R53</span> | Ratto et al. 2021, Patient-specific modelling of blood coagulation | [10.1007/s11538-021-00890-8](https://doi.org/10.1007/s11538-021-00890-8) | full text |
| <span id="r54">R54</span> | Varner 2026, ParetoEnsembles.jl | [10.48550/arXiv.2603.29986](https://doi.org/10.48550/arXiv.2603.29986) | full text (preprint) |
| <span id="r55">R55</span> | Zarnitsina et al. 1996, Intrinsic pathway model II | [10.1016/s0049-3848(96)00197-1](https://doi.org/10.1016/s0049-3848%2896%2900197-1) | abstract |
