/* js/init/22-areas.js — Код запуску теми: інструмент «Область». Прив'язка кнопок тулбара й нижньої панелі.
   Звичайний скрипт: спільна глобальна область з рештою файлів. Виконується при запуску (порядок як у вихідному коді). */

  toolArea = document.getElementById('toolArea');
  toolArea.addEventListener('click', function(){ tool='area'; selected=null; cloneAnchor=null; showAreas=true; updateToolButtons(); render(); });
  // Кнопка «Область» поруч із «Сітка / Колізії»: увімкнена — області видно, вимкнена — ховаються
  document.getElementById('areaViewToggle').addEventListener('click', function(e){
    showAreas = !showAreas; e.currentTarget.classList.toggle('active', showAreas);
    if(!showAreas){ areaSelId = null; if(tool==='area' && typeof buildModeBar==='function') buildModeBar(); } // приховані області більше не виділені
    render();
  });
