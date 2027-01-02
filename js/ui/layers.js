/* js/ui/layers.js — Шари та стрічка шарів.
   Звичайний скрипт: спільна глобальна область з рештою файлів. Містить лише оголошення функцій — безпечно завантажувати до решти коду. */

  // ---------- ШАРИ: видимість/блокування + РІВЕНЬ (порядок малювання: вищий рівень завжди над нижчим, див. js/sort.js) ----------
  function updateLayersBtnLabel(){ /* стрічка сама показує активний шар підсвіткою, окремий напис не потрібен */ }
  function hideLayerPopup(){ layerPopup.style.display='none'; }
  function renderLayersStrip(){
    layersStrip.innerHTML = '';
    var displayLayers = project.layers.map(function(l,i){ return {l:l,i:i}; }).sort(function(a,b){ return (SortRules.layerLevel(a.l)-SortRules.layerLevel(b.l)) || (a.i-b.i); }).map(function(o){ return o.l; }); // за рівнем (нижчі зліва), при однаковому — як у списку шарів
    displayLayers.forEach(function(lyr){
      
      var btn = document.createElement('button');
      btn.className = 'layer-btn' + (lyr.id===project.activeLayerId ? ' active':'') + (!lyr.visible ? ' hidden-layer':'');
      btn.innerHTML = '<span class="lv-eye">'+(lyr.visible?'👁':'✖')+'</span>'+(lyr.locked?'<span class="lv-lock">🔒</span>':'')+'<div style="margin-top:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">'+escHtml(lyr.name)+' <span style="opacity:.65;font-size:10px">Р'+SortRules.layerLevel(lyr)+'</span></div>';
            var moved = false, startX=0, startY=0; // Видалили lastTapT
      btn.addEventListener('pointerdown', function(e){ moved=false; startX=e.clientX; startY=e.clientY; });
      btn.addEventListener('pointermove', function(e){ if(Math.hypot(e.clientX-startX,e.clientY-startY)>8) moved=true; });
      btn.addEventListener('pointerup', function(e){
        e.preventDefault();
        if(moved) return;
        var now = Date.now();
        // Беремо таймер прямо з об'єкта шару!
        if(now - (lyr._lastTap || 0) < 350){
          pushUndo();
          lyr.visible = !lyr.visible;
          if(selected && selected.type==='placement'){ var pp=placementById(selected.id); if(pp && pp.layerId===lyr.id) selected=null; }
          lyr._lastTap = 0; // Скидаємо таймер
          saveActiveProject(); render(); renderLayersStrip();
        } else {
          project.activeLayerId = lyr.id;
          lyr._lastTap = now; // Записуємо час кліку в об'єкт
          saveActiveProject(); renderLayersStrip();
        }
      });

      layersStrip.appendChild(btn);
    });
    var addBtn = document.createElement('button');
    addBtn.className = 'add-btn'; addBtn.textContent = '+';
    addBtn.addEventListener('click', function(){
      pushUndo();
      var n = project.layers.length+1;
      var id = 'layer_'+Date.now();
      // baseZ нового шару = максимум серед ІСНУЮЧИХ ЗАРАЗ шарів + LAYER_Z_STEP. Рахується
      // щоразу наново від актуального стану — якщо, наприклад, 3-й шар (baseZ 30) видалили,
      // а лишились 1 і 2 (10, 20), новий шар отримає 30, а НЕ якесь "успадковане" число.
      var curL = project.layers.find(function(l){ return l.id===project.activeLayerId; });
      var lyr = {id:id, name:t('layerDefaultName')+' '+n, visible:true, locked:false, level:SortRules.layerLevel(curL), baseZ:nextLayerBaseZ()}; // рівень нового шару = рівень активного
      project.layers.push(lyr);
      project.activeLayerId = id;
      saveActiveProject(); renderLayersStrip();
      layersStrip.scrollLeft = layersStrip.scrollWidth; // прокрутити праворуч, щоб одразу було видно новий шар
    });
    layersStrip.appendChild(addBtn);
    var gearBtn = document.createElement('button');
    gearBtn.className = 'add-btn'; gearBtn.textContent = '⚙';
    gearBtn.addEventListener('click', function(){ showLayerGearMenu(gearBtn); });
    layersStrip.appendChild(gearBtn);
  }
    function shadowLayerLabel(lyr){
    var t = lyr.shadowLayerId && project.layers.find(function(l){ return l.id === lyr.shadowLayerId; });
    return t ? t.name + ' (Р' + SortRules.layerLevel(t) + ')' : 'той самий шар';
  }
    function showLayerGearMenu(btnEl){
    var lyr = project.layers.find(function(l){return l.id===project.activeLayerId;});
    if(!lyr) return;
    var rect = btnEl.getBoundingClientRect();
    layerPopup.innerHTML =
      '<button data-a="lock">'+(lyr.locked ? '🔓 '+t('unlockBtn') : '🔒 '+t('lockBtn'))+'</button>'+
      '<button data-a="rename">'+t('renameBtn2')+'</button>'+
      '<button data-a="level">🎚 Рівень шару: '+SortRules.layerLevel(lyr)+'</button>'+
      '<button data-a="shadowlayer">🌑 Тіні цього шару: '+escHtml(shadowLayerLabel(lyr))+'</button>'+
      '<button data-a="fill">🟩 Заливка тайлом' + (lyr.fill ? ' (' + lyr.fill.w + 'x' + lyr.fill.h + ')' : '') + '</button>'+
      '<button data-a="merge">'+t('mergeVisibleBtn')+'</button>'+
      '<button class="del" data-a="del">'+t('delLayerFullBtn')+'</button>';
    layerPopup.style.left = Math.max(4, Math.min(window.innerWidth-160, rect.left-100)) + 'px';
    layerPopup.style.top = (rect.top - 310) + 'px';
    layerPopup.style.display = 'block';
    
    layerPopup.onclick = function(e){
      var b = e.target.closest('button'); if(!b) return;
      var a = b.dataset.a;
            if(a==='lock'){
        pushUndo(); lyr.locked = !lyr.locked;
        if(lyr.locked && selected) { selected = null; } // Скидаємо виділення при блокуванні
        saveActiveProject(); render(); renderLayersStrip();
      } else if(a==='rename'){
        var nn = prompt(t('renameLayerPrompt'), lyr.name);
        if(nn){ pushUndo(); lyr.name = nn; saveActiveProject(); renderLayersStrip(); }
      } else if(a==='level'){
        // РІВЕНЬ шару = головний ключ порядку малювання. Число, може бути від'ємним; однакові рівні в різних шарів — дозволені.
        var lv = prompt('Рівень шару (число, може бути від\'ємним). Вищий рівень малюється над нижчим:', String(SortRules.layerLevel(lyr)));
        if(lv!==null){
          var lvn = parseInt(lv);
          if(!isNaN(lvn)){ pushUndo(); lyr.level = lvn; saveActiveProject(); render(); renderLayersStrip(); }
        }
      } else if(a==='shadowlayer'){
        // Тінь належить поверхні, на яку падає: її рівень = рівень шару, обраного тут. 0 = на тому ж шарі, що й об'єкт.
        var others = project.layers.filter(function(l){ return l.id !== lyr.id; });
        if(!others.length){ toast('Потрібен ще один шар — шар поверхні'); hideLayerPopup(); return; }
        var curIdx = 0; others.forEach(function(l, i){ if(l.id === lyr.shadowLayerId) curIdx = i + 1; });
        var sv = prompt('Куди класти тіні об\'єктів цього шару (шар поверхні, на яку вони падають).\n0 = на тому ж шарі\n' +
          others.map(function(l, i){ return (i + 1) + ' = ' + l.name + ' (Р' + SortRules.layerLevel(l) + ')'; }).join('\n'), String(curIdx));
        if(sv !== null){
          var sn = parseInt(sv);
          if(!isNaN(sn) && sn >= 0 && sn <= others.length){
            pushUndo();
            if(sn === 0) delete lyr.shadowLayerId; else lyr.shadowLayerId = others[sn - 1].id;
            placementsEpoch++; saveActiveProject(); render(); renderLayersStrip();
          }
        }
      } else if(a==='fill'){
        twOpenFillDialog(lyr);
      } else if(a==='merge'){
        var visLayers = project.layers.filter(function(l){ return l.visible && !l.locked; });
        if(visLayers.length < 2){ toast(t('toastNeedTwoLayers')); hideLayerPopup(); return; }
        var mLv = SortRules.layerLevel(visLayers[0]);
        if(visLayers.some(function(l){ return SortRules.layerLevel(l) !== mLv; })){ toast('Об\'єднати можна лише шари з однаковим рівнем'); hideLayerPopup(); return; }
        if(confirm(t('confirmMergeLayers'))){
          pushUndo();
          // z ТЕПЕР АБСОЛЮТНИЙ і не залежить від baseZ шару — тому merge більше НЕ рахує
          // жодної арифметики над p.z. Просто перепризначаємо layerId, усі z лишаються
          // такими, якими були. Обʼєкти зберігають свій візуальний порядок автоматично,
          // бо comparePlacements сортує тільки за p.z (і y), а не за шаром.
          var targetLayer = visLayers.reduce(function(best,l){ return (best===null || (l.baseZ||0)>(best.baseZ||0)) ? l : best; }, null);
          visLayers.forEach(function(l){
            if(l.id === targetLayer.id) return;
            project.placements.forEach(function(p){
              if(p.layerId === l.id) p.layerId = targetLayer.id;
            });
          });
          project.layers = project.layers.filter(function(l){ return !l.visible || l.id === targetLayer.id; });
          project.activeLayerId = targetLayer.id;
          selected = null;
          saveActiveProject(); render(); renderLayersStrip();
          toast(t('toastLayersMerged'));
        }
      } else if(a==='del'){
        if(project.layers.length<=1){ toast(t('cantDelLastLayer')); }
        else if(confirm("Увага: це видалить сам шар і ВСІ тайли, які на ньому стоять! Продовжити?")){
          pushUndo();
          // ПРАВИЛЬНО: Фільтруємо і ВИДАЛЯЄМО всі тайли, які належать цьому шару
          project.placements = project.placements.filter(function(p){ return p.layerId !== lyr.id; });
          // Видаляємо сам шар. baseZ ІНШИХ шарів НЕ чіпаємо — вони так і лишаються зі своїми
          // числами (шар 1=10, шар 3=30 — видалили шар 2 — лишається 10 і 30, без жодного
          // "стиснення").
          project.layers = project.layers.filter(function(l){return l.id!==lyr.id;});
          project.activeLayerId = project.layers[0].id;
          selected = null; saveActiveProject(); render(); renderLayersStrip();
        }
      }
      hideLayerPopup();

      
    };
  }
