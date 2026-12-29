# Thermodynamics {#chap:thermo}

::: {.marginstep title="Micro vs. Macro"}
Individual particles $\{\vec{q}_i, \vec{p}_i\}$ map via statistical mechanics to macroscopic state variables $(T, P, V, \dots)$ in the limit $N \sim 10^{23}$.
:::

To properly study statistical physics, a brief review of thermodynamics is necessary. Thermodynamics can be thought of as the "macroscopic" counterpart of statistical physics. It deals with systems containing a large number of particles ($N \sim 10^{23}$), where following individual trajectories is impractical and collective phenomena emerge. We follow primarily the approach of [@HuangKerson1987Sm/K].

A thermodynamic state is specified by [extensive quantities]{.defi} (such as $V, U, S, N$), which scale with system size, and [intensive quantities]{.defi} (such as $T, P, \mu$), which remain invariant under rescaling. We focus on equilibrium states, where macroscopic observables are stationary and thermal, mechanical, and chemical equilibrium hold.[^eq-note]

[^eq-note]: Time independence alone does not imply thermodynamic equilibrium—steady currents can maintain a non-equilibrium stationary state.

Processes connecting equilibrium states are classified as:

1. **Reversible:** the system follows a continuous sequence of equilibrium states without dissipation, and reversing the process restores both system and surroundings.
2. **Irreversible:** reversing the system inevitably leaves a net change in the surroundings. Even an arbitrarily slow (quasi-static) process with friction is irreversible.

::: {.figure #fig:reversible-irreversible src="figures/tikz/reversible-irreversible.tikz" caption="Comparison between reversible and irreversible processes." width="96%"}
:::

## Equations of State and Exact Differentials {#sec:exact-diff}

For a simple compressible fluid at fixed particle number, a mechanical equation of state constrains the state variables through

\begin{equation}\label{eq:eos}
f(P, V, T) = 0.
\end{equation}

Unlike state functions such as the internal energy $U$, heat $\delta Q$ and work $\delta W$ are generally path-dependent transfers. Consider a smooth one-form $\omega = \sum_i A_i(x)\,\mathrm{d}x^i$. Its exterior derivative reads

\begin{align}
\mathrm{d}\omega &= \sum_{i < j}\left(\partialder{A_j}{x^i} - \partialder{A_i}{x^j}\right)\mathrm{d}x^i \wedge \mathrm{d}x^j, \label{eq:ext-deriv} \\
\mathrm{d}\omega = 0 &\iff \partialder{A_j}{x^i} = \partialder{A_i}{x^j} \qquad \forall\, i, j. \label{eq:closed-cond}
\end{align}

::: {.marginstep title="Path dependence"}
Take $\delta F = K_1 y\,\mathrm{d}x + K_2 x\,\mathrm{d}y$ from $(0,0)$ to $(1,1)$. Along $x$ then $y$: $K_2$. Along $y$ then $x$: $K_1$. If $K_1 \neq K_2$, no state function $F$ exists.
:::

::: {.remark}
Exactness ($\omega = \mathrm{d}F$) always implies closedness ($\mathrm{d}\omega = 0$). On a simply connected domain, the converse also holds.
:::

::: {.marginfig #fig:venn src="figures/tikz/reversible-venn.tikz" caption="Every reversible transformation is quasi-static, but not every quasi-static one is reversible."}
:::

## The Zeroth and First Laws {#sec:laws}

::: {.axiom #ax:zeroth title="Zeroth Law of Thermodynamics"}
Thermodynamic equilibrium is a transitive relation: if $A$ is in thermal equilibrium with $B$, and $B$ is in thermal equilibrium with $C$, then $A$ is in thermal equilibrium with $C$.
:::

The first law expresses conservation of energy for a closed system:

\begin{equation}\label{eq:first-law}
\mathrm{d}U = \delta Q - \delta W,
\end{equation}

with heat absorbed *by* the system and work done *by* the system taken positive. For reversible processes allowing particle exchange, the fundamental thermodynamic relation reads

\begin{equation}\label{eq:fundamental}
\mathrm{d}U = T\,\mathrm{d}S - P\,\mathrm{d}V + \mu\,\mathrm{d}N.
\end{equation}

::: {.watchout title="Generalised work and sign conventions"}
In general, the infinitesimal work done *by* the system reads
$$
\delta W = (P\,\mathrm{d}V - H\,\mathrm{d}M - E\,\mathrm{d}P_{\mathrm{el}} + \dots) - \sum_\alpha \mu_\alpha\,\mathrm{d}N_\alpha,
$$
so compressing a gas ($\mathrm{d}V < 0$) and magnetising a sample along $H$ ($\mathrm{d}M > 0$) both represent work performed *on* the system.
:::

::: {.physicalmeaning title="Exactness of internal energy"}
Although $\delta Q$ and $\delta W$ in Eq. \eqref{eq:first-law} depend individually on the chosen path, their difference $\mathrm{d}U$ is exact: integrating around any closed cycle yields $\oint \mathrm{d}U = 0$, so $\oint \delta Q = \oint \delta W$.
:::

::: {.workedexample title="Heat capacities from the fundamental relation"}
Using Eq. \eqref{eq:eos} to express $U = U(T, V, N)$ and comparing with Eq. \eqref{eq:fundamental} at constant $N$ gives
$$
C_{V,N} = \derinpoint{U}{T}{V,N}, \qquad C_{P,N} = \derinpoint{U}{T}{P,N} + P\derinpoint{V}{T}{P,N}.
$$
For an ideal gas, $PV = Nk_B T$ and $U = U(T, N)$, recovering Mayer's relation $C_P - C_V = Nk_B$.
:::

::: {.goingfurther title="Thermodynamic limit and surface corrections"}
For systems with short-range interactions, surface contributions scale as $N^{2/3}$ while bulk energies scale as $N$. Taking $N, V \to \infty$ at fixed density $\rho = N/V$ isolates universal bulk thermodynamics—a theme central to the renormalization group [@ScalingRenormalization].
:::

:::: {.exercise #ex:maxwell-rel}
Starting from the fundamental relation \eqref{eq:fundamental}, derive the Maxwell relation connecting entropy and pressure at fixed $(T, N)$ via the Gibbs free energy $G = U - TS + PV$.

::: {.solution}
Taking the total differential of $G = U - TS + PV$ and substituting Eq. \eqref{eq:fundamental} yields
$$
\mathrm{d}G = -S\,\mathrm{d}T + V\,\mathrm{d}P + \mu\,\mathrm{d}N.
$$
By the closedness criterion \eqref{eq:closed-cond} applied to $\mathrm{d}G$ at constant $N$, equality of mixed second partial derivatives gives
$$
\derinpoint{S}{P}{T,N} = -\derinpoint{V}{T}{P,N}.
$$
:::
::::
