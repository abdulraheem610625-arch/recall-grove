const diagrams=new Map([
  [
    "Aerospace engineering",
    "term-aerospace-engineering"
  ],
  [
    "Aerodynamics",
    "term-aerodynamics"
  ],
  [
    "Sonar",
    "term-sonar"
  ],
  [
    "Radar",
    "term-radar"
  ],
  [
    "Hyperbolic discounting",
    "term-hyperbolic-discounting"
  ],
  [
    "Outlier",
    "term-outlier"
  ],
  [
    "Endpoint",
    "term-endpoint"
  ],
  [
    "Legitimate endpoint",
    "term-legitimate-endpoint"
  ]
]);
export function vocabularyDiagram(deck,front){return deck==="English Vocabulary"&&diagrams.has(front)? "vocabulary-terminology/"+diagrams.get(front)+".svg":null;}
