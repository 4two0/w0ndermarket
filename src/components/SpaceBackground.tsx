"use client";

import { useEffect, useRef } from "react";

/**
 * Lebendiger Weltraum-Hintergrund (Look vom Kollegen-Shop, neutral übernommen):
 *  - WebGL-Nebel-Shader (#gl): sanft driftende blaue Nebelschwaden + Lichtbänder.
 *  - Canvas-Sternenfeld (#stars): parallaxe Sterne, die auf Maus/Scroll reagieren,
 *    plus gelegentliche Sternschnuppen.
 * Beides liegt fest hinter dem gesamten Inhalt (pointer-events: none), pausiert bei
 * verstecktem Tab und respektiert prefers-reduced-motion (statischer Nebel, ruhige Sterne).
 * Fällt ohne WebGL sauber auf einen Farbverlauf zurück.
 */
export default function SpaceBackground() {
  const glRef = useRef<HTMLCanvasElement | null>(null);
  const starsRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = matchMedia("(pointer: fine)").matches;
    const mouse = { x: 0.5, y: 0.35, sx: 0.5, sy: 0.35 };
    let scrollY = 0;
    const cleanups: Array<() => void> = [];

    const onPointer = (e: PointerEvent) => {
      mouse.x = e.clientX / innerWidth;
      mouse.y = e.clientY / innerHeight;
    };
    const onScroll = () => {
      scrollY = window.scrollY;
    };
    if (finePointer) addEventListener("pointermove", onPointer, { passive: true });
    addEventListener("scroll", onScroll, { passive: true });
    cleanups.push(() => removeEventListener("pointermove", onPointer));
    cleanups.push(() => removeEventListener("scroll", onScroll));

    // ---- Nebel (WebGL) -------------------------------------------------------
    (function nebula() {
      const cv = glRef.current;
      if (!cv) return;
      const gl = cv.getContext("webgl", { antialias: false, alpha: true, powerPreference: "low-power" });
      if (!gl) {
        cv.style.background = "radial-gradient(900px 600px at 50% 10%,#0d2a66,#03060d 70%)";
        return;
      }
      const vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
      const fs = `precision mediump float;
uniform vec2 uRes;uniform float uT;uniform vec2 uM;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.02+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  vec2 mp=(vec2(uM.x,1.-uM.y)-.5)*vec2(uRes.x/uRes.y,1.);
  vec2 p=uv+mp*.05;
  float t=uT*.05;
  vec2 q=vec2(fbm(p*1.5+t),fbm(p*1.5+vec2(5.2,1.3)-t));
  float f=fbm(p*1.7+q*2.3+vec2(0.,t));
  vec3 col=vec3(.006,.011,.03);
  col=mix(col,vec3(.025,.09,.30),smoothstep(.28,.82,f));
  col+=vec3(.05,.22,.72)*pow(f,3.)*.85*smoothstep(1.3,.0,length(uv-vec2(0.,.1)));
  col+=vec3(.2,.5,1.)*pow(q.x*q.y,2.)*.28;
  for(int i=0;i<3;i++){
    float fi=float(i);
    float y=.16*sin(uv.x*(1.5+fi*.45)+uT*(.16+fi*.05)+fi*2.1)+(fi-1.)*.24+.04*sin(uv.x*5.+uT*.3+fi);
    float d=abs(uv.y-y-.06);
    float env=1.-smoothstep(.0,1.2,abs(uv.x));
    col+=vec3(.10,.40,1.)*(.0042/(d+.0045))*(.55+.45*sin(uv.x*3.+uT*.4+fi))*env*.5;
  }
  float md=length(uv-mp);
  col+=vec3(.12,.3,.75)*.07/(md*md*5.+.2);
  col+=vec3(.07,.18,.5)*.55*exp(-length((uv-vec2(0.,.3))*vec2(.75,1.3))*2.1);
  col*=1.-.7*dot(uv*.8,uv*.8);
  col*=.58;
  col+=(h(gl_FragCoord.xy+uT)-.5)*.012;
  gl_FragColor=vec4(col,1.);
}`;
      const sh = (type: number, src: string) => {
        const o = gl.createShader(type)!;
        gl.shaderSource(o, src);
        gl.compileShader(o);
        return o;
      };
      const pr = gl.createProgram()!;
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(pr);
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const uRes = gl.getUniformLocation(pr, "uRes");
      const uT = gl.getUniformLocation(pr, "uT");
      const uM = gl.getUniformLocation(pr, "uM");
      const scale = Math.min(0.6, 900 / Math.max(innerWidth, 900) + 0.1);
      const size = () => {
        cv.width = Math.max(320, Math.floor(innerWidth * scale));
        cv.height = Math.max(200, Math.floor(innerHeight * scale));
        gl.viewport(0, 0, cv.width, cv.height);
        gl.uniform2f(uRes, cv.width, cv.height);
      };
      addEventListener("resize", size);
      cleanups.push(() => removeEventListener("resize", size));
      size();
      const t0 = performance.now();
      let last = 0;
      let raf = 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (document.hidden || now - last < 30) return;
        last = now;
        mouse.sx += (mouse.x - mouse.sx) * 0.06;
        mouse.sy += (mouse.y - mouse.sy) * 0.06;
        gl.uniform1f(uT, reduce ? 5 : (now - t0) / 1000);
        gl.uniform2f(uM, mouse.sx, mouse.sy);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      raf = requestAnimationFrame(frame);
      cleanups.push(() => cancelAnimationFrame(raf));
    })();

    // ---- Sternenfeld (Canvas 2D) --------------------------------------------
    (function stars() {
      const cv = starsRef.current;
      if (!cv) return;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      let w = 0;
      let h = 0;
      let S: Array<{ x: number; y: number; z: number; r: number; p: number; s: number }> = [];
      let shoots: Array<{ x: number; y: number; vx: number; vy: number; l: number }> = [];
      let next = 2500;
      const mk = () => {
        const n = Math.min(260, Math.floor((w * h) / 7000));
        S = Array.from({ length: n }, () => {
          const z = Math.random();
          return { x: Math.random() * w, y: Math.random() * h, z, r: 0.3 + z * 1.5, p: Math.random() * 6.28, s: 0.004 + Math.random() * 0.02 };
        });
      };
      const resize = () => {
        w = cv.width = innerWidth;
        h = cv.height = innerHeight;
        mk();
      };
      addEventListener("resize", resize);
      cleanups.push(() => removeEventListener("resize", resize));
      resize();
      let raf = 0;
      const draw = (now: number) => {
        raf = requestAnimationFrame(draw);
        if (document.hidden) return;
        ctx.clearRect(0, 0, w, h);
        const ox = mouse.sx - 0.5;
        const oy = mouse.sy - 0.5;
        for (const s of S) {
          s.p += reduce ? 0 : s.s;
          const x = (((s.x - ox * s.z * 60) % w) + w) % w;
          const y = (((s.y - oy * s.z * 40 - scrollY * s.z * 0.18) % h) + h) % h;
          const a = 0.2 + 0.8 * Math.abs(Math.sin(s.p));
          ctx.globalAlpha = a * (0.4 + s.z * 0.6);
          ctx.fillStyle = s.z > 0.8 ? "#bfe3ff" : "#fff";
          ctx.beginPath();
          ctx.arc(x, y, s.r, 0, 6.283);
          ctx.fill();
          if (s.z > 0.93 && a > 0.85) {
            ctx.globalAlpha = 0.35;
            ctx.fillRect(x - 7, y - 0.4, 14, 0.8);
            ctx.fillRect(x - 0.4, y - 7, 0.8, 14);
          }
        }
        if (!reduce && now > next) {
          next = now + 3500 + Math.random() * 5000;
          const sx = Math.random() * w * 0.8;
          const sy = Math.random() * h * 0.4;
          shoots.push({ x: sx, y: sy, vx: 9 + Math.random() * 5, vy: 4 + Math.random() * 3, l: 0 });
        }
        shoots = shoots.filter((s) => s.l < 60);
        for (const s of shoots) {
          s.x += s.vx;
          s.y += s.vy;
          s.l++;
          const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 9, s.y - s.vy * 9);
          g.addColorStop(0, "rgba(200,230,255,.95)");
          g.addColorStop(1, "rgba(120,180,255,0)");
          ctx.globalAlpha = 1 - s.l / 60;
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - s.vx * 9, s.y - s.vy * 9);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      };
      raf = requestAnimationFrame(draw);
      cleanups.push(() => cancelAnimationFrame(raf));
    })();

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return (
    <div className="space-bg" aria-hidden="true">
      <canvas ref={glRef} id="gl" className="space-gl" />
      <canvas ref={starsRef} id="stars" className="space-stars" />
    </div>
  );
}
