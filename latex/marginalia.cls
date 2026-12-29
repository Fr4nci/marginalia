% marginalia.cls — Dual-output LaTeX book class for Marginalia
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{marginalia}[2026/12/29 Marginalia Book Class]

\DeclareOption*{\PassOptionsToClass{\CurrentOption}{book}}
\ProcessOptions\relax
\LoadClass[11pt, twoside]{book}

% Engine compatibility
\RequirePackage{iftex}
\ifPDFTeX
  \RequirePackage[utf8]{inputenc}
  \RequirePackage[T1]{fontenc}
\else
  \RequirePackage{fontspec}
\fi

% Load xcolor / palette FIRST to prevent option clashes
\RequirePackage{marginalia-colors}

% Typography: Palatino text & math + Helvetica sans + Courier mono
\ifPDFTeX
  \RequirePackage{mathpazo}
  \RequirePackage[scaled=0.92]{helvet}
  \RequirePackage{courier}
\else
  \RequirePackage{mathpazo}
  \RequirePackage[scaled=0.92]{helvet}
  \RequirePackage{courier}
\fi
\linespread{1.05}
\RequirePackage{microtype}

% Balanced A4 geometry with generous outer margin for margin notes & figures
\RequirePackage[
  a4paper,
  top=2.2cm,
  bottom=2.3cm,
  inner=1.6cm,
  outer=5.6cm,
  marginparwidth=4.4cm,
  marginparsep=0.45cm,
  footskip=1.0cm
]{geometry}
\emergencystretch=1.5em

% Math & layout packages
\RequirePackage{amsmath,amsfonts,amsthm,amssymb,mathtools,mathrsfs}
\RequirePackage{bm}
\RequirePackage{ragged2e}
\RequirePackage[makeroom]{cancel}
\RequirePackage{enumitem}
\RequirePackage{booktabs}
\RequirePackage{multicol,array}
\RequirePackage{etoolbox}
\RequirePackage{xifthen}
\RequirePackage{import}
\RequirePackage{graphicx}
\RequirePackage{pdfpages}
\RequirePackage{transparent}
\RequirePackage{float}
\RequirePackage{varwidth}
\RequirePackage[toc]{appendix}
\RequirePackage{xurl}
\RequirePackage{listings}

% Margin notes & sidenotes
\RequirePackage{marginnote}
\RequirePackage{sidenotes}
\RequirePackage{marginfix}
\setlength{\marginparpush}{10pt}

% TikZ & PGFPlots
\RequirePackage{tikz}
\RequirePackage{pgfplots}
\pgfplotsset{compat=newest, colormap/violet}
\usepgfplotslibrary{groupplots}
\usetikzlibrary{positioning, arrows.meta, shapes.geometric, calc, 3d, decorations.pathmorphing, decorations.markings}

% Hyperref & Bookmarks
\RequirePackage{bookmark}
\RequirePackage{nameref}
\RequirePackage{hyperref}
\hypersetup{
  colorlinks=true,
  linkcolor=pmFrame,
  citecolor=gfFrame,
  urlcolor=pmFrame,
  bookmarksnumbered=true,
  bookmarksopen=true
}

% Clean listings style for code blocks
\lstdefinestyle{marginaliacode}{
  basicstyle=\ttfamily\footnotesize,
  backgroundcolor=\color{weBg},
  frame=leftline,
  framerule=2pt,
  rulecolor=\color{pmFrame},
  xleftmargin=8pt,
  framexleftmargin=6pt,
  aboveskip=9pt,
  belowskip=9pt,
  breaklines=true,
  breakatwhitespace=false,
  showstringspaces=false,
  keywordstyle=\color{pmFrame}\bfseries,
  commentstyle=\color{weFrame}\itshape,
  stringstyle=\color{gfFrame},
  numbers=none,
  columns=fullflexible,
  keepspaces=true
}
\lstset{style=marginaliacode}

% List style matching Marginalia (small filled right-pointing triangle)
\setlist[itemize,1]{label=\textcolor{pmFrame}{\scriptsize$\blacktriangleright$}, leftmargin=1.35em, itemsep=2.5pt, topsep=4pt}
\setlist[itemize,2]{label=\textcolor{gray}{\tiny$\bullet$}, leftmargin=1.2em, itemsep=1.5pt}

% Headers & footers
\RequirePackage{fancyhdr}
\pagestyle{fancy}
\fancyhf{}
\fancyhead[LE]{\small\thepage\quad\itshape\nouppercase{\leftmark}}
\fancyhead[RO]{\small\itshape\nouppercase{\leftmark}\quad\thepage}
\renewcommand{\headrulewidth}{0.35pt}
\renewcommand{\footrulewidth}{0pt}
\setlength{\headheight}{15pt}

% Minimalist chapter & section headings (chapter number on the right)
\RequirePackage[explicit]{titlesec}
\titleformat{\chapter}[block]
  {\normalfont\LARGE\bfseries}
  {}
  {0pt}
  {\parbox[b]{0.82\linewidth}{\raggedright #1}\hfill{\fontsize{26}{30}\selectfont\bfseries\textcolor{pmFrame}{\thechapter}}}
  [\vspace{5pt}\textcolor{ruleGray}{\titlerule[0.6pt]}]
\titleformat{name=\chapter,numberless}[block]
  {\normalfont\LARGE\bfseries}
  {}
  {0pt}
  {#1}
  [\vspace{5pt}\textcolor{ruleGray}{\titlerule[0.6pt]}]
\titlespacing*{\chapter}{0pt}{-10pt}{18pt}
\titleformat{\section}{\normalfont\large\bfseries}{\thesection}{0.8em}{#1}
\titleformat{\subsection}{\normalfont\normalsize\bfseries}{\thesubsection}{0.7em}{#1}
\titleformat{\subsubsection}{\normalfont\normalsize\itshape\bfseries}{\thesubsubsection}{0.6em}{#1}

% Four fixed-role callout boxes (tcolorbox)
\RequirePackage[most,breakable]{tcolorbox}
\tcbset{
  mainbox/.style={
    enhanced,
    breakable,
    sharp corners,
    boxrule=0pt,
    leftrule=2.2pt,
    top=5pt, bottom=5pt, left=9pt, right=8pt,
    before skip=9pt, after skip=9pt,
    fonttitle=\bfseries\small,
    fontupper=\small,
    attach title to upper={\par\vspace{2.5pt}}
  }
}

\newtcolorbox{physicalmeaning}[1][]{
  mainbox,
  colframe=pmFrame,
  colback=pmBg,
  coltitle=pmFrame,
  title={Physical meaning\ifstrempty{#1}{}{: #1}}
}

\newtcolorbox{watchout}[1][]{
  mainbox,
  colframe=woFrame,
  colback=woBg,
  coltitle=woFrame,
  title={Watch out\ifstrempty{#1}{}{: #1}}
}

\newtcolorbox{workedexample}[1][]{
  mainbox,
  colframe=weFrame,
  colback=weBg,
  coltitle=weFrame,
  title={Worked example\ifstrempty{#1}{}{: #1}}
}

\newtcolorbox{goingfurther}[1][]{
  mainbox,
  colframe=gfFrame,
  colback=gfBg,
  coltitle=gfFrame,
  title={Going further\ifstrempty{#1}{}{: #1}}
}

% Compact margin helper for short algebra steps / reminders
\newcommand{\marginstep}[2]{%
  \marginpar{%
    \footnotesize\raggedright
    \textcolor{pmFrame}{\textbf{#1}}\\[-2pt]
    \textcolor{ruleGray}{\rule{\linewidth}{0.4pt}}\\[2pt]
    #2
  }%
}

% Compact margin figure helper (auto-fits wide TikZ diagrams or PDFs)
\newsavebox{\mfigbox}
\newcommand{\marginfig}[3][]{%
  \marginpar{%
    \centering
    \sbox{\mfigbox}{#2}%
    \ifdim\wd\mfigbox>\linewidth
      \resizebox{\linewidth}{!}{\usebox{\mfigbox}}%
    \else
      \usebox{\mfigbox}%
    \fi
    \par\vspace{3pt}%
    \footnotesize\raggedright\textcolor{doc}{#3}%
    \ifstrempty{#1}{}{\label{#1}}%
  }%
}

% Defined term highlight (like quarto-livrejs .defi)
\newcommand{\defi}[1]{\textbf{\textcolor{pmFrame}{#1}}}

% Clean left-bordered quote environment
\renewtcolorbox{quote}{
  blanker,
  breakable,
  left=12mm,
  borderline west={1.5pt}{10pt}{pmFrame},
  before skip=9pt,
  after skip=9pt
}

% Theorem environments matching Marginalia numbering rules
\renewcommand\qedsymbol{$\square$}
\newtheoremstyle{cleanthm}{7pt}{7pt}{\itshape}{}{\bfseries}{.}{0.5em}{}
\newtheoremstyle{cleandef}{7pt}{7pt}{\normalfont}{}{\bfseries}{.}{0.5em}{}
\theoremstyle{cleanthm}
\newtheorem{theorem}{Theorem}[section]
\newtheorem{cor}{Corollary}[theorem]
\newtheorem{lemna}{Lemma}[theorem]
\newtheorem{lemma}[lemna]{Lemma}
\newtheorem{prop}{Proposition}[section]
\newtheorem{proposition}[prop]{Proposition}
\theoremstyle{cleandef}
\newtheorem{definition}{Definition}[section]
\newtheorem{exercise}{Exercise}[chapter]
\newtheorem{example}{Example}[chapter]
\newtheorem{axiom}{Axiom}[chapter]
\theoremstyle{remark}
\newtheorem*{remark}{Remark}

% Helper macros preserved from Marginalia
\newcommand{\incfig}[1]{%
  \def\svgwidth{\columnwidth}%
  \import{./figures/}{#1.pdf_tex}%
}
\DeclarePairedDelimiter{\abs}{\lvert}{\rvert}
\newcommand*\circled[1]{\tikz[baseline=(char.base)]{
  \node[shape=circle,draw,inner sep=1pt] (char) {#1};}}
\newcommand{\innerprod}[2]{\langle #1, #2 \rangle}

% Equation numbering per chapter (matches Marginalia and engine/indexer.js)
\numberwithin{equation}{chapter}
\numberwithin{figure}{chapter}
\numberwithin{table}{chapter}

% Appendix naming
\renewcommand\appendixpagename{Appendix}
\renewcommand\appendixtocname{Appendix}
\renewcommand{\appendixpage}{}

% Exercise <-> Solution bidirectional hyperlinks
\newcommand{\marginaliaexerciselink}[1]{%
  \par\vspace{2pt}{\footnotesize\hyperlink{sol:#1}{\textcolor{pmFrame}{$\rightarrow$ See solution}}}%
}
\newcommand{\marginaliasolutionentry}[3]{%
  \par\vspace{6pt}\noindent\hypertarget{sol:#1}{\textbf{\textcolor{pmFrame}{Solution #2}} \textnormal{\footnotesize(\hyperlink{ex:#1}{back to exercise}, #3)}}\par\vspace{2pt}%
}

% Book metadata macros
\newcommand{\@booksubtitle}{}
\newcommand{\booksubtitle}[1]{\renewcommand{\@booksubtitle}{#1}}
\newcommand{\@bookinstitution}{}
\newcommand{\bookinstitution}[1]{\renewcommand{\@bookinstitution}{#1}}
\newcommand{\@bookyear}{}
\newcommand{\bookyear}[1]{\renewcommand{\@bookyear}{#1}}
\newcommand{\@bookcoverimage}{}
\newcommand{\bookcoverimage}[1]{\renewcommand{\@bookcoverimage}{#1}}
\newcommand{\@bookdedication}{}
\newcommand{\bookdedication}[1]{\renewcommand{\@bookdedication}{#1}}
\newcommand{\@bookauthorline}{}
\newcommand{\bookauthorline}[1]{\renewcommand{\@bookauthorline}{#1}}

% Marginalia-style title page + optional dedication page
\newcommand{\makemarginaliatitle}{%
  \newgeometry{left=2.5cm, right=2.5cm, top=1.5cm, bottom=1.5cm}%
  \begin{titlepage}
    \centering
    \vspace*{2.2cm}
    {\huge\bfseries \@title \par}
    \ifdefempty{\@booksubtitle}{}{%
      \vspace{0.55cm}
      {\large\itshape \@booksubtitle \par}
    }%
    \vspace{1.6cm}
    {\large \ifdefempty{\@bookauthorline}{\@author}{\@bookauthorline} \par}
    \ifdefempty{\@bookcoverimage}{}{%
      \vspace{1.6cm}
      \begin{figure}[H]
        \centering
        \includegraphics[width=0.88\linewidth,keepaspectratio]{\@bookcoverimage}
      \end{figure}
    }%
    \vfill
    \textcolor{ruleGray}{\hrule height 0.5pt}
    \vspace{0.4cm}
    {\small \@bookinstitution
      \ifdefempty{\@bookyear}{}{\quad---\quad \@bookyear}\par}
  \end{titlepage}
  \restoregeometry
  \ifdefempty{\@bookdedication}{}{%
    \thispagestyle{empty}
    \vspace*{8cm}
    \begin{flushright}
      \begin{minipage}{0.6\textwidth}
        \itshape\small
        \noindent \@bookdedication
      \end{minipage}
    \end{flushright}
    \vfill
    \newpage
  }%
}

\endinput
