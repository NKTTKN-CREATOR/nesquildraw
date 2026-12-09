import {animate} from "animejs";

function ribbonPath(row, phase) {
  const points = [];
  for (let column = 0; column <= 84; column++) {
    const t = column / 84;
    const angle = 2 * Math.PI * (t * 1.25 + phase);
    const depth = row / 25 - .5;
    const x = t * 1440 + Math.sin(angle) * depth * 190;
    const y = 302 + Math.sin(angle) * 114 + depth * 182 * Math.cos(angle);
    points.push((column ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1));
  }
  return points.join(" ");
}

export function installRibbon(hero, reduced) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns,"svg");
  svg.setAttribute("class","ink-ribbon");
  svg.setAttribute("viewBox","0 0 1440 600");
  svg.setAttribute("preserveAspectRatio","xMidYMid slice");
  svg.setAttribute("aria-hidden","true");
  const paths = [];
  for (let i=0;i<26;i++) {
    const path = document.createElementNS(ns,"path");
    path.setAttribute("d",ribbonPath(i,0));
    path.setAttribute("stroke",i%5===0?"#c6a477":"#a56b79");
    svg.append(path);
    paths.push(path);
  }
  hero.prepend(svg);
  if (reduced) return ()=>svg.remove();
  const movement = animate(paths,{
    d:(_,i)=>ribbonPath(i,.14),
    duration:4800, ease:"inOutSine",loop:true,alternate:true
  });
  const visibility = new IntersectionObserver(([entry])=>entry.isIntersecting?movement.play():movement.pause());
  visibility.observe(hero);
  return ()=>{visibility.disconnect();movement.revert();svg.remove();};
}
