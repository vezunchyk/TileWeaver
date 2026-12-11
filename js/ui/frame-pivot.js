/* js/ui/frame-pivot.js — Режим «Pivot» в редакторі кадрів: це ТОЙ САМИЙ pivot-редактор, що й в налаштуваннях текстури
   (картинка з крапкою і зоною за її межами, пресети, живе прев'ю на сітці 3×3/5×5, стрілки ±1px, вирівнювання по ромбу
   клітинки), але він працює з pivot ВИБРАНОГО кадру. Жодної копії коду: готові блоки (#livePreviewPanel, #singlePivotSection,
   #edgeAnchorSection) на час редактора кадрів переносяться в #fmPivotPane і повертаються назад на закритті.
   Звичайний скрипт, лише оголошення функцій. */

  // Що зараз редагує pivot-пікер: кадр з редактора кадрів (режим «Pivot») або тайл цілком (як раніше).
  function pvSubject(tile){
    var ih = tile.img.naturalHeight;
    if(fmPivotBound && frameMarkList && frameMarkList.length){
      var f = frameMarkList[Math.min(fmSel, frameMarkList.length-1)];
      return { sx:f.x, iw:f.w, ih:ih };
    }
    var iw = (tile.animFrames > 1) ? tile.img.naturalWidth / tile.animFrames : tile.img.naturalWidth;
    return { sx:0, iw:iw, ih:ih };
  }
  function fmPivotAttach(){
    if(fmPivotAttached) return;
    var pane = document.getElementById('fmPivotPane');
    fmPivotHolders = [];
    ['livePreviewPanel', 'singlePivotSection', 'edgeAnchorSection'].forEach(function(id){
      var el = document.getElementById(id), ph = document.createComment('fm-holder-' + id);
      el.parentNode.insertBefore(ph, el);
      fmPivotHolders.push({ el:el, ph:ph });
      pane.appendChild(el);
    });
    document.getElementById('singlePivotSection').style.display = 'block'; // у модалці він схований для кадрів різної ширини
    document.getElementById('edgeAnchorSection').style.display = '';       // ромб прив'язки потрібен у редакторі кадрів (для вибраного кадру)
    fmPivotAttached = true;
  }
  function fmPivotDetach(){
    if(!fmPivotAttached) return;
    fmPivotBound = false;
    fmPivotHolders.forEach(function(h){ h.ph.parentNode.insertBefore(h.el, h.ph); h.ph.parentNode.removeChild(h.ph); });
    fmPivotHolders = []; fmPivotAttached = false;
    toggleVariableFramesUI(); // поверне singlePivotSection у стан, який йому належить у модалці текстури
    if(fmPivotSaved){ pendingPivotX = fmPivotSaved.x; pendingPivotY = fmPivotSaved.y; pendingAnchorMode = fmPivotSaved.am; pendingEdgeT = fmPivotSaved.et; fmPivotSaved = null; updateEdgeAnchorDotPos(); }
    fmPivotCropKey = '';
    var tile = project.tiles[renameTargetId];
    if(tile){ pivotPickerImg.src = tile.dataURL; }
    updatePivotDot();
  }
  // Підтягує pivot-пікер під вибраний кадр: його pivot, його вирізана картинка. Зворотний запис (пікер → кадр) робить updatePivotDot().
  function fmPivotSync(){
    if(!fmPivotBound || !frameMarkList.length) return;
    var f = frameMarkList[fmSel], tile = frameMarkTile, ih = tile.img.naturalHeight;
    document.getElementById('fmPivotTitle').textContent = 'Кадр ' + (fmSel+1) + ' з ' + frameMarkList.length + ' · pivot цього кадру';
    pendingPivotX = f.pivotX; pendingPivotY = f.pivotY;
    // Прив'язка до ромба — теж СВОЯ у кожного кадру: підтягуємо її з вибраного кадру ДО будь-якого запису назад
    if(f.anchorMode){ pendingAnchorMode = f.anchorMode; pendingEdgeT = f.edgeAnchorT || 0; }
    var key = f.x + '_' + f.w + '_' + ih;
    if(key !== fmPivotCropKey){
      fmPivotCropKey = key;
      var c = document.createElement('canvas'); c.width = f.w; c.height = ih;
      c.getContext('2d').drawImage(tile.img, f.x, 0, f.w, ih, 0, 0, f.w, ih);
      pivotPickerImg.src = c.toDataURL();
    }
    updateEdgeAnchorDotPos();
    updatePivotDot();
  }
