export function calculateTitration(volumeAdded, acidConc, acidVol, baseConc, acidType = 'HCl', baseType = 'NaOH') {
  const molesAcid = acidConc * (acidVol / 1000);
  const molesBase = baseConc * (volumeAdded / 1000);
  const totalVolLiters = (acidVol + volumeAdded) / 1000;
  const equivalenceVolume = (molesAcid / baseConc) * 1000;

  // Acid/Base strength factors (1.0 = strong, <1.0 = weak)
  const acidStrengths = { 
    HCl: 1.0,      // Strong acid
    HNO3: 1.0,     // Strong acid  
    H2SO4: 1.8,    // Diprotic (releases 2 H+)
    CH3COOH: 0.3   // Weak acid (acetic acid)
  };
  
  const baseStrengths = { 
    NaOH: 1.0,     // Strong base
    KOH: 1.0,      // Strong base
    NH3: 0.4       // Weak base (ammonia)
  };
  
  const acidFactor = acidStrengths[acidType] || 1.0;
  const baseFactor = baseStrengths[baseType] || 1.0;

  // Calculate reaction progress (0-1)
  const reactionProgress = Math.min(2, Math.max(0, molesBase / molesAcid));

  if (reactionProgress < 0.9) {
    // ACID PHASE - pH 1-4 (slow rise)
    const excessAcid = (molesAcid - molesBase) / totalVolLiters;
    const pH = Math.max(0.5, Math.min(4, -Math.log10(Math.max(1e-6, excessAcid * acidFactor))));
    return { pH, stage: 'ACID', color: '#ff4444' };
    
  } else if (reactionProgress <= 1.1) {
    // EQUIVALENCE ZONE - Sharp pH jump 4→10
    const eqProgress = (reactionProgress - 0.9) / 0.2; // 0 to 1 across equivalence
    const pH = 4 + (eqProgress * 6 * acidFactor * baseFactor); // Sharp jump!
    return { 
      pH: Math.max(4, Math.min(10, pH)), 
      stage: 'EQUIVALENCE', 
      color: '#00ff88' 
    };
    
  } else {
    // BASE PHASE - pH 10-13 (slow rise)
    const excessBase = (molesBase - molesAcid) / totalVolLiters;
    const pOH = Math.max(1, Math.min(12, -Math.log10(Math.max(1e-6, excessBase * baseFactor))));
    const pH = Math.min(14, 14 - pOH);
    return { pH, stage: 'BASE', color: '#4444ff' };
  }
}

export async function getAIFeedback(experimentData, currentStep) {
  const targetVol = (currentStep.acidConc * currentStep.acidVol) / currentStep.baseConc;
  const progress = Math.min(120, (currentStep.volume / targetVol) * 100);
  
  // Dynamic feedback based on chemical types
  const acidName = currentStep.acidType === 'CH3COOH' ? 'acetic acid' : 
                  currentStep.acidType === 'H2SO4' ? 'sulfuric acid' : 
                  `${currentStep.acidType.toLowerCase()} acid`;
  
  const baseName = currentStep.baseType === 'NH3' ? 'ammonia solution' : 
                  `${currentStep.baseType.toLowerCase()} solution`;

  if (progress < 20) {
    return `Perfect start! Adding ${baseName} to neutralize ${acidName}. Keep going! 💧`;
  }
  
  if (progress < 80) {
    return `Excellent technique! ${progress.toFixed(0)}% to equivalence. Add ${(targetVol-currentStep.volume).toFixed(1)} mL more ${baseName}.`;
  }
  
  if (Math.abs(currentStep.volume - targetVol) < 0.5) {
    return `🎉 PERFECT TITRATION! Equivalence point reached exactly at ${targetVol.toFixed(1)} mL. pH = ${(currentStep.pH || 7).toFixed(1)}`;
  }
  
  if (progress > 110) {
    return `Overshot equivalence point. ${acidName} fully neutralized. Reset for maximum accuracy! 🔄`;
  }
  
  return `Very close to equivalence! Final adjustment needed. You're doing great! 🎯`;
}
