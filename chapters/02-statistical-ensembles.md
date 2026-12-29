# Statistical Ensembles {#chap:ensembles}

In Chapter \ref{chap:thermo} we reviewed macroscopic equilibrium thermodynamics. We now connect Eq. \eqref{eq:fundamental} to microscopic Hamiltonians $\hamiltonian(q, p)$ on phase space $\Gamma \subset \RR[6N]$ [@pathria2021statistical; @Friedli_Velenik_2017].

## The Canonical Ensemble {#sec:canonical}

::: {.definition #def:partition-fn title="Canonical Partition Function"}
For a classical system of $N$ indistinguishable particles in a volume $V$ coupled to a thermal reservoir at inverse temperature $\beta = (k_B T)^{-1}$, the [canonical partition function]{.defi} is
\begin{equation}\label{eq:Z-canonical}
Z_N(\beta, V) = \frac{1}{N!\,h^{3N}} \int_{\Gamma} \mathrm{d}^{3N}q\,\mathrm{d}^{3N}p\; e^{-\beta \hamiltonian(q, p)}.
\end{equation}
:::

::: {.marginfig #fig:tonks src="figures/fig_ch3_tonks.pdf" caption="Example PDF figure automatically converted to SVG: exact Tonks gas EOS compared with virial truncations."}
:::

The connection to thermodynamics is established by the Helmholtz free energy $F(\beta, V, N) = -\beta^{-1}\ln Z_N(\beta, V)$, from which every equilibrium expectation value follows by differentiation.

::: {.theorem #thm:energy-fluct title="Energy Fluctuations"}
In the canonical ensemble \eqref{eq:Z-canonical}, the mean energy and its variance satisfy
$$
\mean{E} = -\derinpoint{\ln Z_N}{\beta}{V,N}, \qquad \mean{(\Delta E)^2} = k_B T^2 C_V.
$$
:::

::: {.proof}
Differentiating Eq. \eqref{eq:Z-canonical} once with respect to $\beta$ pulls down $-\hamiltonian$, yielding $\mean{E} = -Z_N^{-1}\partial_\beta Z_N = -\partial_\beta \ln Z_N$. A second derivative produces
$$
\partial_\beta^2 \ln Z_N = \mean{\hamiltonian^2} - \mean{\hamiltonian}^2 = \mean{(\Delta E)^2}.
$$
Using $\partial_\beta = -k_B T^2 \partial_T$ immediately gives $\mean{(\Delta E)^2} = k_B T^2 (\partial_T \mean{E})_{V,N} = k_B T^2 C_V$.
:::

::: {.corollary #cor:relative-fluct title="Vanishing Relative Fluctuations"}
For extensive systems where $\mean{E} \propto N$ and $C_V \propto N$, the relative energy fluctuation decays as $\sqrt{\mean{(\Delta E)^2}} / \mean{E} = O(N^{-1/2})$.
:::

## Summary of Fundamental Ensembles {#sec:ensemble-table}

::: {.table #tab:ensembles caption="Comparison of the three standard equilibrium ensembles."}
| Ensemble | Fixed Variables | Partition Function | Potential |
| :--- | :---: | :---: | :--- |
| Microcanonical | $(E, V, N)$ | $\Omega(E, V, N)$ | $S = k_B \ln \Omega$ |
| Canonical | $(T, V, N)$ | $Z_N(\beta, V)$ | $F = -k_B T \ln Z_N$ |
| Grand canonical | $(T, V, \mu)$ | $\mathcal{Z}(\beta, V, \mu)$ | $\Phi_G = -k_B T \ln \mathcal{Z}$ |
:::

> "The laws of statistical mechanics explain why the equilibrium state is overwhelmingly the most probable macrostate in the thermodynamic limit."

## Quick Numerical Check {#sec:num-check}

The Python snippet below evaluates the exact 1D Tonks gas compressibility factor $Z = (1 - \eta)^{-1}$ and compares it with its truncated virial expansion up to $B_4$:

```{.python #lst:tonks caption="Tonks gas compressibility factor vs. virial truncations."}
import numpy as np

eta = np.linspace(0.0, 0.7, 8)
z_exact = 1.0 / (1.0 - eta)
z_virial4 = 1.0 + eta + eta**2 + eta**3
print(np.round(z_exact - z_virial4, 4))
```

As shown in Table \ref{tab:ensembles} and Theorem \ref{thm:energy-fluct}, ensemble equivalence holds whenever fluctuations stay Gaussian—a calculation performed systematically with the saddle-point method in Appendix \ref{chap:saddle-point}.

:::: {.exercise #ex:two-level}
Consider $N$ non-interacting two-level systems with energies $\varepsilon \in \{0, \Delta\}$. Compute the canonical partition function $Z_N(\beta)$, the mean energy $\mean{E}$, and the high-temperature limit of the entropy $S$.

::: {.solution}
Because the systems are independent, $Z_N(\beta) = z_1(\beta)^N$ with $z_1(\beta) = 1 + e^{-\beta \Delta}$. Differentiating $-\ln Z_N$ gives
$$
\mean{E} = \frac{N \Delta}{1 + e^{\beta \Delta}}.
$$
As $T \to \infty$ ($\beta \Delta \to 0$), $z_1 \to 2$ and $S = k_B \ln Z_N + \mean{E}/T \to N k_B \ln 2$.
:::
::::
