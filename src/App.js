import React, { useState, useEffect, useRef } from 'react';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

function App() {
  const [params, setParams] = useState({
    acidType: 'HCl',
    baseType: 'NaOH',
    acidConc: 0.1,
    baseConc: 0.1,
    acidVol: 25,
    dropSize: 0.1,
    indicator: 'phenolphthalein'
  });

  const [experiment, setExperiment] = useState({ drops: [] });
  const [mode, setMode] = useState('practice');
  const [challenge, setChallenge] = useState(null);
  const [score, setScore] = useState(() => {
    try {
      return parseInt(localStorage.getItem('chemxHighScore') || '0');
    } catch {
      return 0;
    }
  });
  const [viewMode, setViewMode] = useState('graph');
  const [helpOpen, setHelpOpen] = useState(false);
  const canvasRef = useRef(null);
  const animationRef = useRef(null);

  const calculatePH = (volumeAdded) => {
    const { acidVol, acidConc, baseConc, acidType, baseType } = params;
    const molesAcid = (acidVol * acidConc) / 1000;
    const molesBase = (volumeAdded * baseConc) / 1000;
    const totalVol = (acidVol + volumeAdded) / 1000;
    const equivVol = (molesAcid / baseConc) * 1000;

    const clampPH = (ph) => Math.max(0.5, Math.min(13.5, ph));

    if ((acidType === 'HCl' || acidType === 'H2SO4') && (baseType === 'NaOH' || baseType === 'KOH')) {
      if (volumeAdded < equivVol) {
        const excessH = (molesAcid - molesBase) / totalVol;
        return clampPH(-Math.log10(Math.max(excessH, 1e-7)));
      } else if (volumeAdded > equivVol) {
        const excessOH = (molesBase - molesAcid) / totalVol;
        return clampPH(14 + Math.log10(Math.max(excessOH, 1e-7)));
      }
      return 7.0;
    }

    if (acidType === 'CH3COOH' && (baseType === 'NaOH' || baseType === 'KOH')) {
      if (volumeAdded < equivVol) {
        const molesSalt = molesBase;
        const molesAcidLeft = molesAcid - molesBase;
        if (molesAcidLeft <= 0) return 12;
        const ratio = molesSalt / molesAcidLeft;
        return clampPH(4.76 + Math.log10(Math.max(ratio, 1e-10)));
      } else {
        const excessOH = (molesBase - molesAcid) / totalVol;
        return clampPH(14 + Math.log10(Math.max(excessOH, 1e-7)));
      }
    }

    if ((acidType === 'HCl' || acidType === 'H2SO4') && baseType === 'NH3') {
      if (volumeAdded < equivVol) {
        const excessH = (molesAcid - molesBase) / totalVol;
        return clampPH(-Math.log10(Math.max(excessH, 1e-7)));
      } else {
        const molesSalt = molesAcid;
        const molesBaseLeft = molesBase - molesAcid;
        if (molesBaseLeft <= 0) return 2;
        const ratio = molesSalt / molesBaseLeft;
        return clampPH(9.25 - Math.log10(Math.max(ratio, 1e-10)));
      }
    }

    return 7.0;
  };

  const getMolecularData = React.useCallback(() => {
    const { acidVol, acidConc, baseConc, acidType, baseType } = params;
    const molesAcid = (acidVol * acidConc) / 1000;
    const volumeAdded = experiment.drops.length * params.dropSize;
    const molesBase = (volumeAdded * baseConc) / 1000;
    
    // Calculate reacted and unreacted species
    const molesReacted = Math.min(molesAcid, molesBase);
    const molesAcidLeft = Math.max(0, molesAcid - molesBase);
    const molesBaseLeft = Math.max(0, molesBase - molesAcid);
    const molesWater = molesReacted;
    
    // Scale factor for visualization (show ~50 molecules max)
    const scale = 50 / Math.max(molesAcid + molesBase, 0.001);
    
    return {
      // Unreacted acid molecules
      acidMolecules: Math.round(molesAcidLeft * scale * 1000),
      // Unreacted base molecules
      baseMolecules: Math.round(molesBaseLeft * scale * 1000),
      // H+ ions (for strong acids)
      hIons: acidType !== 'CH3COOH' ? Math.round(molesAcidLeft * scale * 1000) : 0,
      // OH- ions (for strong bases)
      ohIons: baseType !== 'NH3' ? Math.round(molesBaseLeft * scale * 1000) : 0,
      // Water molecules formed
      waterMolecules: Math.round(molesWater * scale * 1000),
      // Salt ions (products)
      saltIons: Math.round(molesReacted * scale * 1000 * 2), // 2 ions per salt
      acidType,
      baseType
    };
  }, [params, experiment.drops.length]);

  const getIndicatorColor = (pH) => {
    if (params.indicator === 'phenolphthalein') {
      return pH < 8.2 ? 'rgba(255,255,255,0.1)' : 'rgba(255,20,147,0.8)';
    }
    if (params.indicator === 'methylorange') {
      return pH < 3.1 ? 'rgba(255,68,68,0.9)' : pH < 4.4 ? 'rgba(255,140,0,0.9)' : 'rgba(255,255,0,0.8)';
    }
    if (params.indicator === 'bromothymol') {
      return pH < 6.0 ? 'rgba(255,255,0,0.8)' : pH < 7.6 ? 'rgba(50,205,50,0.8)' : 'rgba(30,144,255,0.8)';
    }
    return pH < 7 ? 'rgba(255,100,100,0.4)' : 'rgba(100,100,255,0.4)';
  };

  const addDrop = () => {
    const dropIndex = experiment.drops.length;
    const volumeAdded = (dropIndex + 1) * params.dropSize;
    const pH = calculatePH(volumeAdded);
    const equivVol = (params.acidVol * params.acidConc) / params.baseConc;

    let stage = volumeAdded < equivVol * 0.5 ? 'ACID EXCESS' :
                volumeAdded < equivVol * 0.95 ? 'BUFFER' :
                volumeAdded < equivVol * 1.05 ? 'EQUIVALENCE' : 'BASE EXCESS';

    const newDrop = {
      id: Date.now() + dropIndex,
      volume: volumeAdded,
      pH: Math.round(pH * 100) / 100,
      stage,
      color: volumeAdded > equivVol ? '#4444ff' : '#ff4444',
      equivVol
    };

    setExperiment(prev => ({ drops: [...prev.drops, newDrop] }));
    setTimeout(() => checkChallenge(newDrop), 100);
  };

  const startChallenge = () => {
    const challenges = [
      { desc: 'Strong-Strong', acid: 'HCl', base: 'NaOH', acidC: 0.1, baseC: 0.1, targetPH: 7.0, maxDrops: 250 },
      { desc: 'Weak Acid + Strong Base', acid: 'CH3COOH', base: 'NaOH', acidC: 0.1, baseC: 0.1, targetPH: 8.7, maxDrops: 250 },
      { desc: 'Strong Acid + Weak Base', acid: 'HCl', base: 'NH3', acidC: 0.1, baseC: 0.1, targetPH: 5.3, maxDrops: 250 }
    ];

    const randomChallenge = challenges[Math.floor(Math.random() * challenges.length)];
    setChallenge(randomChallenge);
    setParams(prev => ({
      ...prev,
      acidType: randomChallenge.acid,
      baseType: randomChallenge.base,
      acidConc: randomChallenge.acidC,
      baseConc: randomChallenge.baseC,
      acidVol: 25,
      dropSize: 0.1
    }));
    setExperiment({ drops: [] });
    setMode('challenge');
  };

  const checkChallenge = (lastDrop) => {
    if (!challenge || !lastDrop || mode !== 'challenge') return;
    const phClose = Math.abs(lastDrop.pH - challenge.targetPH) <= 0.5;
    const dropsClose = Math.abs(experiment.drops.length - challenge.maxDrops) <= 10;

    if (phClose && dropsClose) {
      const newScore = score + 100;
      setScore(newScore);
      try {
        localStorage.setItem('chemxHighScore', newScore.toString());
      } catch (e) {
        console.log('Could not save score');
      }
      alert(`🎉 CHALLENGE COMPLETE!\n+100 points | New Score: ${newScore}\n${challenge.desc}`);
      setMode('practice');
      setChallenge(null);
    }
  };

  useEffect(() => {
    if (viewMode !== '3d' || !canvasRef.current) {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      return;
    }
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    
    // Initialize particles
    let particles = [];
    
    const initParticles = () => {
      particles = [];
      const molData = getMolecularData();
      
      const colors = {
        acid: params.acidType === 'CH3COOH' ? '#ff4444' : '#20c997',
        base: params.baseType === 'NH3' ? '#4f46e5' : '#f97316',
        hIon: '#ff6b6b',
        ohIon: '#4dabf7',
        water: '#339af0',
        salt: '#ffd43b'
      };
      
      // Add acid molecules
      for (let i = 0; i < molData.acidMolecules; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.5,
          vy: (Math.random() - 0.5) * 0.5,
          radius: 6,
          color: colors.acid,
          type: 'acid',
          label: params.acidType === 'CH3COOH' ? 'CH₃COOH' : params.acidType
        });
      }
      
      // Add base molecules
      for (let i = 0; i < molData.baseMolecules; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.5,
          vy: (Math.random() - 0.5) * 0.5,
          radius: 6,
          color: colors.base,
          type: 'base',
          label: params.baseType === 'NH3' ? 'NH₃' : params.baseType
        });
      }
      
      // Add H+ ions
      for (let i = 0; i < molData.hIons; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 1,
          vy: (Math.random() - 0.5) * 1,
          radius: 4,
          color: colors.hIon,
          type: 'hIon',
          label: 'H⁺'
        });
      }
      
      // Add OH- ions
      for (let i = 0; i < molData.ohIons; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 1,
          vy: (Math.random() - 0.5) * 1,
          radius: 4,
          color: colors.ohIon,
          type: 'ohIon',
          label: 'OH⁻'
        });
      }
      
      // Add water molecules
      for (let i = 0; i < Math.min(molData.waterMolecules, 30); i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.3,
          vy: (Math.random() - 0.5) * 0.3,
          radius: 5,
          color: colors.water,
          type: 'water',
          label: 'H₂O'
        });
      }
      
      // Add salt ions
      for (let i = 0; i < Math.min(molData.saltIons, 20); i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.7,
          vy: (Math.random() - 0.5) * 0.7,
          radius: 4,
          color: colors.salt,
          type: 'salt',
          label: i % 2 === 0 ? 'Na⁺' : 'Cl⁻'
        });
      }
    };
    
    initParticles();
    
    const animate = () => {
      ctx.fillStyle = 'rgba(10, 14, 39, 0.3)';
      ctx.fillRect(0, 0, width, height);
      
      // Update and draw particles
      particles.forEach(p => {
        // Update position
        p.x += p.vx;
        p.y += p.vy;
        
        // Bounce off walls
        if (p.x < p.radius || p.x > width - p.radius) p.vx *= -1;
        if (p.y < p.radius || p.y > height - p.radius) p.vy *= -1;
        
        // Keep in bounds
        p.x = Math.max(p.radius, Math.min(width - p.radius, p.x));
        p.y = Math.max(p.radius, Math.min(height - p.radius, p.y));
        
        // Draw particle
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 15;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        
        // Draw label for some particles
        if (Math.random() < 0.1) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'white';
          ctx.font = '10px Arial';
          ctx.textAlign = 'center';
          ctx.fillText(p.label, p.x, p.y - p.radius - 5);
        }
      });
      
      ctx.shadowBlur = 0;
      
      animationRef.current = requestAnimationFrame(animate);
    };
    
    animationRef.current = requestAnimationFrame(animate);
    
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [viewMode, params, experiment.drops, getMolecularData]);

  const chartData = {
    labels: experiment.drops.map(d => d.volume.toFixed(1)),
    datasets: [{
      label: 'pH Curve',
      data: experiment.drops.map(d => d.pH),
      borderColor: '#00d4ff',
      backgroundColor: 'rgba(0,212,255,0.2)',
      tension: 0.4,
      fill: true,
      pointBackgroundColor: experiment.drops.map(d => d.color),
      pointRadius: 6,
      pointHoverRadius: 9
    }]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: { min: 0, max: 14, title: { display: true, text: 'pH', color: 'white' }, ticks: { color: 'white' }, grid: { color: 'rgba(255,255,255,0.1)' } },
      x: { title: { display: true, text: 'Base Volume (mL)', color: 'white' }, ticks: { color: 'white' }, grid: { color: 'rgba(255,255,255,0.1)' } }
    },
    plugins: { legend: { labels: { color: 'white' } } }
  };

  const lastDrop = experiment.drops[experiment.drops.length - 1];
  const liquidHeight = Math.min(((experiment.drops.length * params.dropSize) / (params.acidVol + 50)) * 280, 280);
  const indicatorColor = lastDrop ? getIndicatorColor(lastDrop.pH) : 'rgba(255,255,255,0.1)';
  const molData = getMolecularData();

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg,#0a0e27 0%,#000814 100%)', color: 'white', fontFamily: 'Calibri,Arial,sans-serif' }}>
      <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '2rem' }}>

        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '4rem', background: 'linear-gradient(45deg,#00d4ff,#7c3aed)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            ChemX Titration Lab 🧪⚗️
          </h1>
          <p style={{ fontSize: '1.4rem', color: '#94a3b8' }}>
            {mode === 'challenge' ? `🎯 CHALLENGE | Score: ${score} | Target pH: ${challenge?.targetPH}` : '📚 Practice Mode'}
          </p>
        </div>

        <div style={{ background: 'rgba(15,23,42,0.95)', padding: '2rem', borderRadius: '1.5rem', marginBottom: '2rem', backdropFilter: 'blur(20px)' }}>
          <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'end', flexWrap: 'wrap', justifyContent: 'center' }}>
            <div style={{ flex: '1', minWidth: '250px' }}>
              <h4 style={{ color: '#00d4ff', textAlign: 'center' }}>🧪 Acid</h4>
              <select value={params.acidType} onChange={e => setParams({ ...params, acidType: e.target.value })} style={{ width: '100%', padding: '1rem', background: '#1e293b', color: 'white', borderRadius: '0.75rem', marginBottom: '0.5rem', border: 'none' }}>
                <option>HCl</option>
                <option>CH3COOH</option>
                <option>H2SO4</option>
              </select>
              <input type="number" step="0.01" value={params.acidConc} onChange={e => setParams({ ...params, acidConc: +e.target.value })} placeholder="Conc (M)" style={{ width: '100%', padding: '1rem', background: '#1e293b', color: 'white', borderRadius: '0.75rem', marginBottom: '0.5rem', border: 'none' }} />
              <input type="number" value={params.acidVol} onChange={e => setParams({ ...params, acidVol: +e.target.value })} placeholder="Volume (mL)" style={{ width: '100%', padding: '1rem', background: '#1e293b', color: 'white', borderRadius: '0.75rem', border: 'none' }} />
            </div>

            <div style={{ flex: '1', minWidth: '250px' }}>
              <h4 style={{ color: '#4444ff', textAlign: 'center' }}>⚗️ Base</h4>
              <select value={params.baseType} onChange={e => setParams({ ...params, baseType: e.target.value })} style={{ width: '100%', padding: '1rem', background: '#1e293b', color: 'white', borderRadius: '0.75rem', marginBottom: '0.5rem', border: 'none' }}>
                <option>NaOH</option>
                <option>NH3</option>
                <option>KOH</option>
              </select>
              <input type="number" step="0.01" value={params.baseConc} onChange={e => setParams({ ...params, baseConc: +e.target.value })} placeholder="Conc (M)" style={{ width: '100%', padding: '1rem', background: '#1e293b', color: 'white', borderRadius: '0.75rem', marginBottom: '0.5rem', border: 'none' }} />
              <select value={params.indicator} onChange={e => setParams({ ...params, indicator: e.target.value })} style={{ width: '100%', padding: '1rem', background: '#1e293b', color: 'white', borderRadius: '0.75rem', border: 'none' }}>
                <option value="phenolphthalein">Phenolphthalein</option>
                <option value="methylorange">Methyl Orange</option>
                <option value="bromothymol">Bromothymol Blue</option>
                <option value="none">No Indicator</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <button onClick={addDrop} style={{ padding: '1.5rem 2rem', background: '#10b981', color: 'white', borderRadius: '1rem', fontSize: '1.2rem', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>
                💧 Add Drop<br /><small>({experiment.drops.length} drops)</small>
              </button>
              <button onClick={() => setExperiment({ drops: [] })} style={{ padding: '1rem', background: 'rgba(239,68,68,0.6)', color: 'white', borderRadius: '1rem', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>
                🧹 Reset
              </button>
              <button onClick={mode === 'challenge' ? () => { setMode('practice'); setChallenge(null); } : startChallenge}
                style={{ padding: '1rem', background: mode === 'challenge' ? '#ef4444' : '#8b5cf6', color: 'white', borderRadius: '1rem', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>
                {mode === 'challenge' ? '❌ Exit Challenge' : '🚀 New Challenge'}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', marginTop: '1.5rem' }}>
            <button onClick={() => setViewMode('graph')} style={{ padding: '1rem 3rem', borderRadius: '2rem', background: viewMode === 'graph' ? '#10b981' : 'rgba(16,185,129,0.3)', border: '2px solid #10b981', color: 'white', fontWeight: 'bold', fontSize: '1.1rem', cursor: 'pointer' }}>
              📈 Graph View
            </button>
            <button onClick={() => setViewMode('3d')} style={{ padding: '1rem 3rem', borderRadius: '2rem', background: viewMode === '3d' ? '#8b5cf6' : 'rgba(139,92,246,0.3)', border: '2px solid #8b5cf6', color: 'white', fontWeight: 'bold', fontSize: '1.1rem', cursor: 'pointer' }}>
              🧬 Molecular View
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2rem' }}>
          <div style={{ background: 'rgba(15,23,42,0.95)', padding: '2rem', borderRadius: '1.5rem', minHeight: '700px', backdropFilter: 'blur(20px)', display: 'flex', flexDirection: 'column' }}>
            {viewMode === 'graph' ? (
              <div style={{ flex: 1, minHeight: '500px' }}>
                <Line data={chartData} options={chartOptions} />
              </div>
            ) : (
              <>
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <canvas ref={canvasRef} width={700} height={500} style={{ borderRadius: '1rem', border: '3px solid #475569', background: '#0a0e27' }} />
                </div>

                <div style={{ marginTop: '1.5rem', padding: '1.5rem', background: 'rgba(30,41,59,0.8)', borderRadius: '1rem', backdropFilter: 'blur(10px)' }}>
                  <h4 style={{ textAlign: 'center', color: '#00d4ff', marginBottom: '1rem' }}>🧬 Molecular Composition</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', fontSize: '0.9rem' }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#ff4444' }}>{molData.acidMolecules}</div>
                      <div>Acid Molecules</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#f97316' }}>{molData.baseMolecules}</div>
                      <div>Base Molecules</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#339af0' }}>{Math.min(molData.waterMolecules, 30)}</div>
                      <div>H₂O Formed</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#ff6b6b' }}>{molData.hIons}</div>
                      <div>H⁺ Ions</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#4dabf7' }}>{molData.ohIons}</div>
                      <div>OH⁻ Ions</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#ffd43b' }}>{Math.min(molData.saltIons, 20)}</div>
                      <div>Salt Ions</div>
                    </div>
                  </div>
                  <p style={{ marginTop: '1rem', fontSize: '0.85rem', color: '#94a3b8', textAlign: 'center' }}>
                    Particles move and collide realistically. Watch neutralization happen live!
                  </p>
                </div>
              </>
            )}

            <div style={{ textAlign: 'center', marginTop: '1rem', fontSize: '1.2rem', color: viewMode === 'graph' ? '#10b981' : '#8b5cf6', fontWeight: 'bold' }}>
              {viewMode === 'graph' ? '📈 TITRATION CURVE' : '🧬 DYNAMIC MOLECULAR SIMULATION'}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <div style={{ background: 'rgba(15,23,42,0.95)', padding: '2rem', borderRadius: '1.5rem', textAlign: 'center', backdropFilter: 'blur(20px)' }}>
              <h3 style={{ color: '#00d4ff', marginBottom: '1rem' }}>Solution Beaker</h3>
              <div style={{ width: '200px', height: '300px', margin: '0 auto', border: '8px solid #94a3b8', borderTop: 'none', borderRadius: '0 0 30px 30px', position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', bottom: 0, width: '100%', height: `${liquidHeight}px`, background: indicatorColor, transition: 'all 0.8s ease' }} />
                <div style={{ position: 'absolute', top: '20px', left: '50%', transform: 'translateX(-50%)', fontSize: '2rem', fontWeight: 'bold', color: '#00d4ff', textShadow: '0 0 10px #000' }}>
                  pH {lastDrop?.pH.toFixed(2) || '7.00'}
                </div>
              </div>
              <div style={{ marginTop: '1.5rem', fontSize: '1.2rem', color: '#94a3b8' }}>
                <div>{lastDrop?.stage || 'Ready'}</div>
                <div>{(experiment.drops.length * params.dropSize).toFixed(1)} mL base added</div>
                <div style={{ marginTop: '0.5rem', fontSize: '1rem' }}>Indicator: {params.indicator.replace(/([A-Z])/g, ' $1').trim()}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div onClick={() => setHelpOpen(!helpOpen)} style={{ position: 'fixed', bottom: '30px', right: '30px', width: '70px', height: '70px', background: 'linear-gradient(135deg,#fbbf24,#f59e0b)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 20px 40px rgba(251,191,36,0.4)', fontSize: '2.5rem', zIndex: 1000 }}>
        ?
      </div>

      {helpOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }} onClick={() => setHelpOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '90%', maxWidth: '800px', maxHeight: '90vh', background: 'rgba(15,23,42,0.98)', borderRadius: '20px', padding: '2rem', overflowY: 'auto', position: 'relative' }}>
            <button onClick={() => setHelpOpen(false)} style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'none', border: 'none', color: 'white', fontSize: '2rem', cursor: 'pointer' }}>×</button>
            <h2 style={{ textAlign: 'center', fontSize: '2.5rem', background: 'linear-gradient(45deg,#00d4ff,#fbbf24)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', marginBottom: '2rem' }}>
              🧪 How to Use ChemX Lab
            </h2>

            <div style={{ marginBottom: '2rem' }}>
              <h3 style={{ color: '#00d4ff', marginBottom: '1rem' }}>Getting Started</h3>
              <p style={{ lineHeight: '1.6' }}>Select your acid and base from the dropdowns, set their concentrations and volumes, then click "Add Drop" to begin the titration. Watch the pH curve build in real-time!</p>
            </div>

            <div style={{ marginBottom: '2rem' }}>
              <h3 style={{ color: '#00d4ff', marginBottom: '1rem' }}>Molecular View 🧬</h3>
              <p style={{ lineHeight: '1.6' }}>Switch to Molecular View to see the actual chemistry happening! Watch molecules collide, ions form, and water molecules appear as neutralization occurs. The particle count updates in real-time based on stoichiometry.</p>
            </div>

            <div style={{ marginBottom: '2rem' }}>
              <h3 style={{ color: '#00d4ff', marginBottom: '1rem' }}>Challenge Mode 🎯</h3>
              <p style={{ lineHeight: '1.6' }}>Test your skills by hitting target pH values with specific drop counts. Earn points and climb the leaderboard!</p>
            </div>

            <div>
              <h3 style={{ color: '#00d4ff', marginBottom: '1rem' }}>Indicators</h3>
              <ul style={{ lineHeight: '1.8', paddingLeft: '1.5rem' }}>
                <li><strong>Phenolphthalein:</strong> Colorless → Pink (pH 8-10)</li>
                <li><strong>Methyl Orange:</strong> Red → Yellow (pH 3-4.4)</li>
                <li><strong>Bromothymol Blue:</strong> Yellow → Blue (pH 6-7.6)</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;