import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';

const vertexShaderSource = `
  attribute vec2 position;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

// Optimized WebGL fragment shader for the shockwave effect
const fragmentShaderSource = `
  precision mediump float;
  uniform vec2 u_resolution;
  uniform float u_time;
  uniform vec3 u_shockwaves[5]; // x, y, startTime (reduced from 10 to 5 for high mobile FPS)
  uniform float u_waveSpeed;
  uniform float u_waveThickness;
  uniform float u_waveGlow;

  void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    vec2 pos = uv;
    float aspect = u_resolution.x / u_resolution.y;
    pos.x *= aspect;
    
    vec3 color = vec3(0.0);
    float alpha = 0.0;
    
    // Vibrant refractive colors inspired by liquid glass
    vec3 cBlue = vec3(0.24, 0.52, 0.98);
    vec3 cCyan = vec3(0.06, 0.82, 0.92);
    vec3 cPurple = vec3(0.65, 0.28, 0.98);
    vec3 cPink = vec3(0.95, 0.32, 0.65);

    for (int i = 0; i < 5; i++) {
      float startTime = u_shockwaves[i].z;
      if (startTime <= 0.0) continue;

      float age = u_time - startTime;
      if (age > 0.0 && age < 3.2) {
        vec2 center = u_shockwaves[i].xy;
        center.x *= aspect;
        
        float dist = distance(pos, center);
        float currentRadius = age * 0.75 * u_waveSpeed;
        float thickness = (0.02 + (age * 0.02)) * u_waveThickness;
        
        for(int j = 0; j < 4; j++) {
          float offset = float(j) * (0.045 + age * 0.012);
          float r = currentRadius - offset;
          
          if (r > 0.0) {
            float ring = smoothstep(r - thickness, r, dist) - smoothstep(r, r + thickness, dist);
            
            vec3 ringColor;
            if (j == 0) ringColor = cBlue;
            else if (j == 1) ringColor = cCyan;
            else if (j == 2) ringColor = cPurple;
            else ringColor = cPink;
            
            float fade = smoothstep(3.2, 0.0, age) * smoothstep(0.0, 0.1, age);
            float glow = exp(-abs(dist - r) * 7.0) * 0.7 * u_waveGlow;
            
            color += ringColor * (ring + glow) * fade;
            alpha += (ring + glow) * fade;
          }
        }
      }
    }
    
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), clamp(alpha, 0.0, 0.85));
  }
`;

function createShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext, vertexShader: WebGLShader, fragmentShader: WebGLShader) {
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export interface WebGLCanvasRef {
  triggerShockwave: (normalizedX: number, normalizedY: number) => void;
}

export interface ShockwaveConfig {
  waveSpeed: number;
  waveThickness: number;
  waveGlow: number;
  particleSpeed: number;
}

export const WebGLCanvas = forwardRef<WebGLCanvasRef, { config?: ShockwaveConfig }>(({ config }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startLoopRef = useRef<() => void>(() => {});
  
  const configRef = useRef(config || {
    waveSpeed: 1.0,
    waveThickness: 1.0,
    waveGlow: 1.0,
    particleSpeed: 1.0
  });

  useEffect(() => {
    if (config) {
      configRef.current = config;
    }
  }, [config]);
  
  // Store up to 5 shockwaves (x, y, startTime)
  const shockwavesRef = useRef<Float32Array>(new Float32Array(15));
  const currentIdxRef = useRef(0);
  
  useImperativeHandle(ref, () => ({
    triggerShockwave: (normalizedX: number, normalizedY: number) => {
      const idx = (currentIdxRef.current % 5) * 3;
      shockwavesRef.current[idx] = normalizedX;
      shockwavesRef.current[idx + 1] = normalizedY;
      shockwavesRef.current[idx + 2] = performance.now() / 1000.0;
      currentIdxRef.current += 1;
      
      // Wake up render loop on demand
      startLoopRef.current();
    }
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    // Performance context configuration
    const gl = canvas.getContext('webgl', { 
      alpha: true, 
      antialias: false,
      depth: false, 
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    });
    
    if (!gl) {
      console.warn('WebGL not supported or disabled on device');
      return;
    }

    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
    if (!vertexShader || !fragmentShader) return;

    const program = createProgram(gl, vertexShader, fragmentShader);
    if (!program) return;

    const positionAttributeLocation = gl.getAttribLocation(program, 'position');
    const resolutionUniformLocation = gl.getUniformLocation(program, 'u_resolution');
    const timeUniformLocation = gl.getUniformLocation(program, 'u_time');
    const shockwavesUniformLocation = gl.getUniformLocation(program, 'u_shockwaves[0]') || gl.getUniformLocation(program, 'u_shockwaves');
    const waveSpeedLocation = gl.getUniformLocation(program, 'u_waveSpeed');
    const waveThicknessLocation = gl.getUniformLocation(program, 'u_waveThickness');
    const waveGlowLocation = gl.getUniformLocation(program, 'u_waveGlow');

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    const positions = [
      -1, -1,
       1, -1,
      -1,  1,
      -1,  1,
       1, -1,
       1,  1,
    ];
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

    // Dynamic resolution scaler capped at 1.25x for mobile GPU efficiency
    const resizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const displayWidth = Math.round(window.innerWidth * dpr);
      const displayHeight = Math.round(window.innerHeight * dpr);

      if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
        canvas.width = displayWidth;
        canvas.height = displayHeight;
        gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
      }
    };
    
    window.addEventListener('resize', resizeCanvas, { passive: true });
    resizeCanvas();
    
    gl.clearColor(0.0, 0.0, 0.0, 0.0);

    let animationFrameId: number | null = null;
    let isRunning = false;

    const render = (time: number) => {
      const timeSecs = time * 0.001;

      // Check if any shockwaves are currently active (< 3.2s old)
      let anyActive = false;
      for (let i = 0; i < 5; i++) {
        const start = shockwavesRef.current[i * 3 + 2];
        if (start > 0 && timeSecs - start < 3.2) {
          anyActive = true;
          break;
        }
      }

      if (!anyActive) {
        // Clear once and pause the loop to preserve 100% GPU / battery on low-end phones
        gl.clear(gl.COLOR_BUFFER_BIT);
        isRunning = false;
        animationFrameId = null;
        return;
      }

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.enableVertexAttribArray(positionAttributeLocation);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      
      gl.vertexAttribPointer(positionAttributeLocation, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(resolutionUniformLocation, gl.canvas.width, gl.canvas.height);
      gl.uniform1f(timeUniformLocation, timeSecs);
      gl.uniform3fv(shockwavesUniformLocation, shockwavesRef.current);
      gl.uniform1f(waveSpeedLocation, configRef.current.waveSpeed);
      gl.uniform1f(waveThicknessLocation, configRef.current.waveThickness);
      gl.uniform1f(waveGlowLocation, configRef.current.waveGlow);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      animationFrameId = requestAnimationFrame(render);
    };

    const startLoop = () => {
      if (!isRunning) {
        isRunning = true;
        animationFrameId = requestAnimationFrame(render);
      }
    };

    startLoopRef.current = startLoop;

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
      }
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full z-[1] pointer-events-none"
      style={{ willChange: 'auto' }}
    />
  );
});

WebGLCanvas.displayName = 'WebGLCanvas';

export default WebGLCanvas;
