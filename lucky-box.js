(function () {
  'use strict';

  const core = window.HemLuckyBox;
  const elements = {
    track: document.getElementById('reel-track'),
    reelWindow: document.getElementById('reel-window'),
    menuGrid: document.getElementById('menu-grid'),
    spinButton: document.getElementById('spin-button'),
    status: document.getElementById('game-status'),
    soundToggle: document.getElementById('sound-toggle'),
    soundIcon: document.getElementById('sound-icon'),
    soundLabel: document.getElementById('sound-label'),
    openingSound: document.getElementById('opening-sound'),
    resultDialog: document.getElementById('result-dialog'),
    resultIcon: document.getElementById('result-icon'),
    resultTitle: document.getElementById('result-title'),
    resultPrice: document.getElementById('result-price'),
    spinAgain: document.getElementById('spin-again')
  };
  const winnerIndex = 20;
  const normalSpinDuration = 7000;
  const resultRevealDelay = 1000;

  let selectedItem = null;
  let spinning = false;
  let soundEnabled = false;
  let animationFrame = 0;
  let completionTimer = 0;
  let soundStopTimer = 0;
  let spinStartedAt = 0;
  let spinDuration = 0;
  let spinTargetDistance = 0;
  const openingSoundBaseVolume = 0.7;
  const soundEffectBoost = 1.2;
  let openingSoundContext = null;
  let openingSoundGain = null;

  elements.openingSound.loop = true;
  elements.openingSound.volume = openingSoundBaseVolume;

  function boostOpeningSound() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      elements.openingSound.volume = Math.min(1, openingSoundBaseVolume * soundEffectBoost);
      return;
    }

    try {
      if (!openingSoundContext) openingSoundContext = new AudioCtx();
      if (!openingSoundGain) {
        const source = openingSoundContext.createMediaElementSource(elements.openingSound);
        openingSoundGain = openingSoundContext.createGain();
        source.connect(openingSoundGain);
        openingSoundGain.connect(openingSoundContext.destination);
      }
      elements.openingSound.volume = 1;
      openingSoundGain.gain.value = openingSoundBaseVolume * soundEffectBoost;
      if (openingSoundContext.state === 'suspended') {
        openingSoundContext.resume().catch((error) => {
          console.warn('Không thể tăng âm lượng Lucky Box:', error);
        });
      }
    } catch (error) {
      elements.openingSound.volume = Math.min(1, openingSoundBaseVolume * soundEffectBoost);
      console.warn('Không thể khuếch đại âm thanh Lucky Box:', error);
    }
  }

  function createLootSlot(item, selected) {
    const slot = document.createElement('li');
    slot.className = `loot-slot${selected ? ' is-selected' : ''}`;
    slot.dataset.category = item.category;

    const icon = document.createElement('span');
    icon.className = 'loot-icon';
    icon.textContent = item.icon;
    icon.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.className = 'loot-name';
    name.textContent = item.name;

    const price = document.createElement('span');
    price.className = 'loot-price';
    price.textContent = core.formatPrice(item.price);

    slot.append(icon, name, price);
    return slot;
  }

  function renderItems(container, items, selectedIndex) {
    const fragment = document.createDocumentFragment();
    items.forEach((item, index) => {
      fragment.appendChild(createLootSlot(item, index === selectedIndex));
    });
    container.replaceChildren(fragment);
  }

  function getWinnerDistance() {
    const winner = elements.track.children[winnerIndex];
    if (!winner) return 0;

    return Math.max(0, winner.offsetLeft + winner.offsetWidth / 2 - elements.reelWindow.clientWidth / 2);
  }

  function alignWinner() {
    elements.track.style.transition = 'none';
    elements.track.style.transform = `translateX(-${getWinnerDistance()}px)`;
  }

  function updateSoundButton() {
    elements.soundToggle.setAttribute('aria-pressed', String(soundEnabled));
    elements.soundIcon.textContent = soundEnabled ? '♫' : '♪';
    elements.soundLabel.textContent = soundEnabled ? 'Âm thanh: bật' : 'Âm thanh: tắt';
  }

  function stopOpeningSound() {
    window.clearTimeout(soundStopTimer);
    soundStopTimer = 0;
    elements.openingSound.pause();
    elements.openingSound.currentTime = 0;
  }

  function playOpeningSound() {
    window.clearTimeout(soundStopTimer);
    soundStopTimer = 0;
    if (!soundEnabled) return;

    try {
      boostOpeningSound();
      elements.openingSound.currentTime = 0;
      const playback = elements.openingSound.play();
      if (playback && typeof playback.catch === 'function') {
        playback.catch(handleOpeningSoundError);
      }
    } catch (error) {
      handleOpeningSoundError(error);
    }
  }

  function handleOpeningSoundError(error) {
    soundEnabled = false;
    stopOpeningSound();
    updateSoundButton();
    elements.status.textContent = 'Không thể phát âm thanh Lucky Box.';
    console.error('Không thể phát opencase.mp3:', error);
  }

  function animateSpin(timestamp) {
    if (!spinning) return;

    const elapsed = Math.min(timestamp - spinStartedAt, spinDuration);
    const progress = core.caseOpeningProgress(elapsed / spinDuration);
    const distance = spinTargetDistance * progress;
    elements.track.style.transform = `translateX(-${distance}px)`;

    if (elapsed >= spinDuration) {
      alignWinner();
      return;
    }

    animationFrame = window.requestAnimationFrame(animateSpin);
  }

  function finishSpin() {
    if (!spinning) return;
    spinning = false;
    window.clearTimeout(completionTimer);
    window.cancelAnimationFrame(animationFrame);
    alignWinner();
    elements.track.children[winnerIndex].classList.add('is-selected');
    elements.spinButton.disabled = false;
    elements.status.textContent = 'Đã có món gợi ý — bạn có thể gọi món này tại quầy.';
    elements.resultIcon.textContent = selectedItem.icon;
    elements.resultTitle.textContent = selectedItem.name;
    elements.resultPrice.textContent = core.formatPrice(selectedItem.price);
    elements.resultDialog.showModal();
    soundStopTimer = window.setTimeout(stopOpeningSound, resultRevealDelay);
  }

  function startSpin() {
    if (spinning) return;
    if (elements.resultDialog.open) elements.resultDialog.close();

    selectedItem = core.pickMenuItem();
    const reelItems = core.buildReel(selectedItem);
    renderItems(elements.track, reelItems, -1);
    elements.track.style.transition = 'none';
    elements.track.style.transform = 'translateX(0px)';
    elements.track.getBoundingClientRect();

    spinning = true;
    spinDuration = normalSpinDuration;
    spinStartedAt = performance.now();
    spinTargetDistance = getWinnerDistance();
    elements.spinButton.disabled = true;
    elements.status.textContent = 'Đang chọn ngẫu nhiên một món trong menu...';
    playOpeningSound();
    animationFrame = window.requestAnimationFrame(animateSpin);
    completionTimer = window.setTimeout(finishSpin, spinDuration + resultRevealDelay);
  }

  function realignAfterResize() {
    if (!selectedItem) return;
    window.requestAnimationFrame(() => {
      if (spinning) {
        spinTargetDistance = getWinnerDistance();
      } else {
        alignWinner();
      }
    });
  }

  window.addEventListener('resize', realignAfterResize);
  if (typeof ResizeObserver === 'function') {
    const reelResizeObserver = new ResizeObserver(realignAfterResize);
    reelResizeObserver.observe(elements.reelWindow);
  }

  elements.spinButton.addEventListener('click', startSpin);
  elements.spinAgain.addEventListener('click', startSpin);
  elements.resultDialog.addEventListener('close', () => elements.spinButton.focus());
  elements.soundToggle.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    updateSoundButton();
    if (soundEnabled && spinning) {
      playOpeningSound();
    } else if (!soundEnabled) {
      stopOpeningSound();
    }
  });

  renderItems(elements.menuGrid, core.MENU_ITEMS, -1);
  renderItems(elements.track, core.buildReel(core.MENU_ITEMS[0]), -1);
  updateSoundButton();
})();
