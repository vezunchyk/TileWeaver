/* js/init/24-terrain.js — Код запуску теми: Генератор трави. Підписки на події, змінні стану, прив'язка кнопок.
   Звичайний скрипт: спільна глобальна область з рештою файлів. Виконується при запуску (порядок як у вихідному коді). */

  // ---------- Трава (меню → 🌱 Трава) ----------
  terrainSettings = { folderId:null, w:100, h:100, scale:10, jitter:30, seed:1, flip:true, replace:true, pcts:{} }; // памʼятається за сесію
  terrainModal = document.getElementById('terrainModal');
  document.getElementById('menuTerrain').addEventListener('click', function(){ menuSheet.style.display='none'; openTerrainModal(); });
  document.getElementById('terrainFolder').addEventListener('change', function(){ terrainSettings.folderId = this.value; terrainSettings.pcts = {}; renderTerrainRows(); });
  ['terrainW','terrainH','terrainScale','terrainJitter','terrainSeed'].forEach(function(id){
    document.getElementById(id).addEventListener('input', function(){ drawTerrainPreview(); });
  });
  document.getElementById('terrainDice').addEventListener('click', function(){
    document.getElementById('terrainSeed').value = 1 + Math.floor(Math.random()*99999); drawTerrainPreview();
  });
  document.getElementById('terrainCancel').addEventListener('click', function(){ terrainModal.style.display = 'none'; });
  document.getElementById('terrainOk').addEventListener('click', function(){ terrainModal.style.display = 'none'; applyTerrain(); });
