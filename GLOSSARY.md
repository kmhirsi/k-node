# Glossary

Canonical domain terms for `k-node`. Use these terms consistently across code, specs, tickets, and UI copy.

| Term              | Definition                                                                                                                                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Corner Segment    | Segment 01 of the site: Khalil's brief introduction, external profile links, and the live 3D `k-node.ch` Node Topology.                                                                                                    |
| Node Topology     | Interactive 3D internet labyrinth navigating from the visitor node through transit hops to `k-node.ch` and its leaves: the public apps (`ptcg.k-node.ch`, `budget.k-node.ch`, `pipelinecity.k-node.ch`) and the Deck Node. |
| Deck Node         | Leaf of the Node Topology that stands for the Project Deck. Shows collection progress and scrolls to Segment 02 when picked.                                                                                               |
| Route Line Map    | The readout of the current route as a line of ring nodes, one per hop: across the top of the hero on wide screens, a list on phones. The same component shows the pack in hand under the deck.                             |
| Live Node         | The one solid teal node in a group of ring nodes (the K2.4 logo's LED): `k-node.ch` on a route, the visitor on the Scroll Rail, the card in hand, the current role in the CV.                                              |
| Scroll Rail       | Fixed hairline in the left gutter on wide screens with one ring node per segment and a Live Node at the scroll position.                                                                                                   |
| Booster Pack      | Sculpted 3D metallic TCG foil pack in Segment 02 that users tear open (drag across or click top seal) to reveal the Project Deck.                                                                                          |
| Project Deck      | Data-driven collection of interactive Project Cards dealt out when the Booster Pack opens (curated from Khalil's public/non-NDA projects).                                                                                 |
| Collection Binder | The sixteen numbered slots in Segment 02 that record which Project Cards have been pulled, how many copies, and which pulls are new. In memory only; it resets on reload.                                                  |
| Project Card      | A two-sided card whose front hosts an interactive demo widget registered by `demoId` and whose back flips via an explicit Details button for specs and links.                                                              |
| Interactive Demo  | A self-contained browser widget registered to a Project Card's front slot (e.g., Causal Self-Attention, CV Reticle, Autonomous Pathfinder, or future project demos).                                                       |
| CV Section        | Segment 03 of the site: sanitized, NDA-safe Experience, Education, Skills, Languages, Connect links, and a "Request full CV" contact action (no public PII or raw CV PDF).                                                 |
