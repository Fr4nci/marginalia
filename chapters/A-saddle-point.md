# Saddle-Point Approximation {#chap:saddle-point}

This appendix demonstrates lettered appendix numbering (`A`, `A.1`, `(A.1)`) alongside the custom Marginalia macros (`\rbrackets`, `\sbrackets`, `\cbrackets`, `\abs`, `\hamiltonian`, `\RR`).

## Gaussian Steepest-Descent Estimate {#sec:saddle-def}

We want to approximate an integral of the form

\begin{equation}\label{eq:saddle-int}
F = \int_{\mathscr{I}} \mathrm{d}x\, \frac{1}{g(x)}\, e^{-f(x)} = \int_{\mathscr{I}} \mathrm{d}x\, e^{-h(x)},
\end{equation}

where $h(x) = f(x) + \ln g(x)$ has a unique global minimum at $x_0 \in \mathscr{I}$ with $h'(x_0) = 0$ and $h''(x_0) > 0$. Expanding around $x_0$ yields

\begin{equation}\label{eq:saddle-result}
F = e^{-h(x_0)} \int_{\mathscr{I}} \mathrm{d}x\, e^{-\frac{1}{2} h''(x_0)(x - x_0)^2} \cbrackets{1 + \mathcal{O}((x-x_0)^3)}
\simeq \sqrt{\frac{2\pi}{h''(x_0)}}\, e^{-h(x_0)}.
\end{equation}

::: {.physicalmeaning title="Why the minimum dominates"}
In statistical mechanics, $h(x) = N \phi(x)$ is extensive, so the Gaussian width scales as $N^{-1/2}$. Relative deviations satisfy $\abs{x - x_0} \sim N^{-1/2}$, directly explaining Corollary \ref{cor:relative-fluct} and the sharp peak around the mean-field order parameter.
:::

## Application to Stirling's Formula {#sec:stirling}

Writing $N! = \int_0^\infty \mathrm{d}x\, x^N e^{-x}$ puts the integrand in the form \eqref{eq:saddle-int} with $h(x) = x - N \ln x$. The minimum sits at $x_0 = N$ with $h''(N) = N^{-1}$. Applying Eq. \eqref{eq:saddle-result} gives

$$
N! \simeq \sqrt{2\pi N} \rbrackets{\frac{N}{e}}^N, \qquad \ln N! \simeq N \ln N - N.
$$
