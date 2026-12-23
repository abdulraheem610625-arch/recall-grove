// Answer media is separate from card content and review identity.
const diagrams = new Map([
 ["Latency","latency"],
 ["Tick","tick"],
 ["Synchronization","synchronization"],
 ["Reconciliation","reconciliation"],
 ["What is a Client?","client"],
 ["What is a Server?","server"],
 ["What is a Host?","host"],
 ["What is Authority?","authority"],
 ["What is State Authority?","state-authority"],
 ["What is Input Authority?","input-authority"],
 ["What is a Proxy?","proxy"],
 ["What is Ping?","ping"],
 ["What is RTT (Round-Trip Time)?","rtt"],
 ["What is Bandwidth?","bandwidth"],
 ["What is a Packet?","packet"],
 ["What is Packet Loss?","packet-loss"],
 ["What is Jitter?","jitter"],
 ["What is Simulation?","simulation"],
 ["What is Tick Rate?","tick-rate"],
 ["What is FPS?","fps"],
 ["What is Game State?","game-state"],
 ["What is Snapshot?","snapshot"],
 ["What is Send Rate?","send-rate"],
 ["What is FixedUpdateNetwork()?","fixed-update-network"],
 ["What is Client-Side Prediction?","prediction"],
 ["What is Resimulation?","resimulation"],
 ["What is Rubber-banding?","rubber-banding"],
 ["What is Runner.IsForward?","is-forward"],
 ["What is Runner.IsResimulation?","is-resimulation"],
 ["What is Interpolation?","interpolation"],
 ["What is Interpolation Buffer?","interpolation-buffer"],
 ["What is Extrapolation?","extrapolation"],
 ["What is Linear Interpolation (Lerp)?","lerp"],
 ["What is Client-Side Prediction vs Extrapolation?","prediction-vs-extrapolation"],
 ["What is Lag Compensation?","lag-compensation"],
 ["What is Hitbox?","hitbox"],
 ["What is Hitbox History?","hitbox-history"],
 ["What is HitboxRoot?","hitbox-root"],
 ["What is Lag-Compensated Raycast?","lag-compensated-raycast"],
 ["What is Lag Compensation vs Resimulation?","lag-compensation-vs-resimulation"]
]);

export function photonDiagram(deck, front){
 if(deck !== "Multiplayer Game Development::Photon Fusion 2") return null;
 const id = diagrams.get(front.trim());
 return id ? "photon-fusion-2/"+id+".svg?v=2" : null;
}
