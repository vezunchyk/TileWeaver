/* js/init/02-autotile.js — Код запуску теми: Автотайлінг «2 матеріали, 14 переходів»: змінні стану й прив'язка кнопок.
   Звичайний скрипт: спільна глобальна область з рештою файлів. Виконується при запуску (порядок як у вихідному коді). */


  // ---------- Автотайлінг ----------
  autotileEditingId = null; // id групи, яку редагуємо (null = нова)
  autotileDraft = { base:null, over:null, t:{} }; // чернетка групи в редакторі: основа, накладка, 14 переходів (слот -> tileId)
  autotilePickerTarget = null; // 'base' | 'over' | ключ слота (corner_N, edge_NE, …)
  autotileListModal = document.getElementById('autotileListModal');
  autotileGroupsList = document.getElementById('autotileGroupsList');
  autotileEditorModal = document.getElementById('autotileEditorModal');
  autotileMats = document.getElementById('autotileMats');
  autotileSlotsGrid = document.getElementById('autotileSlotsGrid');
  autotileTilePickerModal = document.getElementById('autotileTilePickerModal');
  autotilePickerTitle = document.getElementById('autotilePickerTitle');
  autotileTilePickerGrid = document.getElementById('autotileTilePickerGrid');
  document.getElementById('menuAutotile').addEventListener('click', function(){ menuSheet.style.display='none'; openAutotileList(); });
  document.getElementById('autotileFolderBtn').addEventListener('click', function(){ openAutotileFolderPicker(); });
