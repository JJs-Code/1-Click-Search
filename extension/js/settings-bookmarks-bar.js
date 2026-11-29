// Bookmarks Bar Settings Page & Live Preview Controller
(function() {
    const previewStage = document.getElementById('bookmarksBarPreviewStage');
    const previewTrack = document.getElementById('bookmarksBarPreviewTrack');
    const previewBar = document.getElementById('bookmarksBarPreviewBar');
    if (!previewStage || !previewTrack || !previewBar) return;

    const validShapes = ['bar', 'notch', 'island'];
    const validThemes = ['default', 'light', 'dark'];
    const validMaterials = ['solid', 'frosted', 'liquid-glass'];
    const validBorders = ['none', 'solid', 'liquid'];

    function getBorder() {
        let b = readJsonSetting('chromeBookmarksBarBorder', 'none');
        if (b === 'off') b = 'none';
        else if (b === 'on') b = 'liquid';
        return validBorders.includes(b) ? b : 'none';
    }

    function getScale() {
        const raw = parseFloat(readJsonSetting('chromeBookmarksBarScale', 1));
        if (Number.isNaN(raw)) return 1;
        return Math.min(1.5, Math.max(0.75, raw));
    }

    function readJsonSetting(key, fallback) {
        const raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        try { return JSON.parse(raw); } catch(e) { return raw; }
    }

    function getShape() {
        let shape = readJsonSetting('chromeBookmarksBarShape', null);
        if (!shape) {
            const rawLegacyStyle = localStorage.getItem('chromeBookmarksBarStyle');
            if (rawLegacyStyle !== null) {
                const legacyStyle = readJsonSetting('chromeBookmarksBarStyle', 'bar');
                if (legacyStyle === 'classic' || legacyStyle === 'bar') shape = 'bar';
                else if (legacyStyle === 'dynamic-island' || legacyStyle === 'notch') shape = 'notch';
                else shape = 'island';
            } else {
                shape = 'bar';
            }
        }
        return validShapes.includes(shape) ? shape : 'bar';
    }

    function getTheme() {
        let theme = readJsonSetting('chromeBookmarksBarTheme', 'default');
        if (theme === 'frosted-light') theme = 'light';
        else if (theme === 'frosted-dark') theme = 'dark';
        return validThemes.includes(theme) ? theme : 'default';
    }

    function getMaterial() {
        let mat = readJsonSetting('chromeBookmarksBarMaterial', null);
        if (!mat) {
            const rawLegacyTheme = localStorage.getItem('chromeBookmarksBarTheme');
            if (rawLegacyTheme !== null) {
                const legacyTheme = readJsonSetting('chromeBookmarksBarTheme', 'solid');
                if (legacyTheme === 'default' || legacyTheme === 'light' || legacyTheme === 'dark') mat = 'solid';
                else if (legacyTheme === 'frosted-light' || legacyTheme === 'frosted-dark' || legacyTheme === 'glass') mat = 'frosted';
                else if (validMaterials.includes(legacyTheme)) mat = legacyTheme;
                else mat = 'solid';
            } else {
                mat = 'solid';
            }
        }
        if (mat === 'glass') mat = 'frosted';
        return validMaterials.includes(mat) ? mat : 'solid';
    }

    function isSettingOn(key, defaultOn = true) {
        const raw = localStorage.getItem(key);
        if (raw === null) return defaultOn;
        return raw !== '"off"' && raw !== 'off';
    }

    function syncPreviewBackground() {
        const selectedBg = localStorage.getItem('selectedBackground') || 'background-random';
        if (selectedBg === 'background-light') {
            previewStage.style.backgroundImage = 'none';
            previewStage.style.backgroundColor = '#e8eaed';
        } else if (selectedBg === 'background-dark') {
            previewStage.style.backgroundImage = 'none';
            previewStage.style.backgroundColor = '#1c1d21';
        } else if (selectedBg === 'background-custom') {
            const customUrl = localStorage.getItem('customBackgroundUrl') || '';
            if (customUrl) {
                previewStage.style.backgroundImage = `url("${customUrl}")`;
            }
        } else {
            const bgId = selectedBg.replace('background-', '');
            if (selectedBg !== 'background-random' && typeof BACKGROUNDS_BASE_URL !== 'undefined') {
                previewStage.style.backgroundImage = `url("${BACKGROUNDS_BASE_URL}/${bgId}.jpg")`;
            } else if (typeof BACKGROUNDS_BASE_URL !== 'undefined') {
                previewStage.style.backgroundImage = `url("${BACKGROUNDS_BASE_URL}/Treetops.jpg")`;
            }
        }
    }

    function syncPreviewClasses() {
        const showBar = isSettingOn('showChromeBookmarksBar', true);
        const centerBar = isSettingOn('centerChromeBookmarksBar', true);
        const hideTextRaw = localStorage.getItem('hideChromeBookmarksBarText');
        const hideText = hideTextRaw !== null
            ? (hideTextRaw === '"on"' || hideTextRaw === 'on')
            : !isSettingOn('showChromeBookmarksBarText', true);

        const shape = getShape();
        const theme = getTheme();
        const material = getMaterial();
        const border = getBorder();
        const scale = getScale();

        previewStage.style.setProperty('--bookmarks-bar-scale', String(scale));

        const isBarShape = shape === 'bar';
        previewStage.classList.toggle('no-chrome-bookmarks-bar', !showBar);
        previewStage.classList.toggle('left-align-chrome-bookmarks-bar', !centerBar && isBarShape);
        previewStage.classList.toggle('hide-chrome-bookmarks-bar-text', hideText);

        validShapes.forEach(s => previewStage.classList.toggle(`bookmarks-bar-shape-${s}`, s === shape));
        validThemes.forEach(t => previewStage.classList.toggle(`bookmarks-bar-theme-${t}`, t === theme));
        validMaterials.forEach(m => previewStage.classList.toggle(`bookmarks-bar-material-${m}`, m === material));
        validBorders.forEach(b => previewStage.classList.toggle(`bookmarks-bar-border-${b}`, b === border));

        const subControls = document.querySelectorAll('.bookmarksBarSubControl');
        subControls.forEach(el => {
            if (el.id === 'centerBookmarksBarToggleRow') {
                el.style.opacity = !showBar ? '0.45' : '';
                el.style.pointerEvents = showBar ? 'auto' : 'none';
                el.classList.toggle('is-disabled', showBar && !isBarShape);
            } else {
                el.style.opacity = showBar ? '1' : '0.45';
                el.style.pointerEvents = showBar ? 'auto' : 'none';
            }
        });

        const centerCheckbox = document.getElementById('centerChromeBookmarksBarCheckbox');
        if (centerCheckbox) {
            centerCheckbox.checked = isBarShape ? centerBar : true;
        }

        const alignNotice = document.getElementById('bookmarksBarAlignNotice');
        const barModeBtn = document.querySelector('#bookmarksBarShapeGroup .bookmarksBarOptionBtn[data-shape="bar"]');
        if (alignNotice && (isBarShape || !showBar)) {
            alignNotice.classList.add('hidden');
            alignNotice.textContent = '';
        }
        if (barModeBtn && (isBarShape || !showBar)) {
            barModeBtn.classList.remove('bar-mode-highlight');
        }

        syncPreviewBackground();

        if (typeof resolveAutomaticGlassTheme === 'function') {
            const reqId = (syncPreviewClasses._glassReqId = (syncPreviewClasses._glassReqId || 0) + 1);
            resolveAutomaticGlassTheme(previewStage, theme, material, (tone) => {
                if (syncPreviewClasses._glassReqId !== reqId) return;
                previewStage.classList.toggle('bookmarks-bar-auto-light', tone === 'auto-light');
                previewStage.classList.toggle('bookmarks-bar-auto-dark', tone === 'auto-dark');
            });
        } else {
            previewStage.classList.remove('bookmarks-bar-auto-light', 'bookmarks-bar-auto-dark');
        }
    }

    function getFaviconUrl(pageUrl) {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
            return `${chrome.runtime.getURL('_favicon/')}?pageUrl=${encodeURIComponent(pageUrl)}&size=32`;
        }
        return 'icons/globe-blue.svg';
    }

    function renderPreviewItems(nodes) {
        previewTrack.innerHTML = '';
        const hasRealBookmarks = Boolean(nodes && nodes.length > 0);
        let list;

        if (!hasRealBookmarks) {
            list = [
                { title: 'Folder', children: [] },
                { title: 'Work', children: [] },
                { title: 'Tools', children: [] },
                { title: 'Google', url: 'https://www.google.com' },
                { title: 'YouTube', url: 'https://www.youtube.com' },
                { title: 'GitHub', url: 'https://github.com' }
            ];
        } else {
            const folders = nodes.filter(n => !n.url);
            const links = nodes.filter(n => Boolean(n.url));
            if (folders.length === 0) {
                list = [{ title: 'Folder', children: [] }, ...links.slice(0, 3)];
            } else if (links.length === 0) {
                list = folders.slice(0, 4);
            } else {
                const pairCount = Math.min(4, Math.max(1, Math.min(folders.length, links.length)));
                const linkCount = pairCount === 1 ? Math.min(links.length, 2) : pairCount;
                list = [...folders.slice(0, pairCount), ...links.slice(0, linkCount)];
            }
        }

        list.forEach(node => {
            if (node.url) {
                const a = document.createElement('a');
                a.className = 'chromeBookmarkItem';
                a.href = '#';
                a.addEventListener('click', (e) => e.preventDefault());

                const img = document.createElement('img');
                img.className = 'chromeBookmarkFavicon';
                const applyMonochromeTone = () => {
                    if (!img.complete || img.naturalWidth === 0 || (img.src && img.src.includes('globe-blue.svg'))) return;
                    if (typeof detectMonochromeFaviconTone !== 'function') return;
                    const tone = detectMonochromeFaviconTone(img, node.url);
                    img.classList.toggle('chromeBookmarkIconInvertDark', tone === 'dark');
                    img.classList.toggle('chromeBookmarkIconInvertLight', tone === 'light');
                    img.classList.toggle('chromeBookmarkIconInvertHueDark', tone === 'dark-color');
                    img.classList.toggle('chromeBookmarkIconInvertHueLight', tone === 'light-color');
                    img.classList.toggle('chromeBookmarkIconLiftDark', tone === 'dark-tile');
                };
                img.addEventListener('load', applyMonochromeTone);

                const fallbackToResolver = () => {
                    if (typeof loadFaviconWithFallback === 'function') {
                        loadFaviconWithFallback(img, node.url, 32, 'icons/globe-blue.svg');
                    } else {
                        img.src = 'icons/globe-blue.svg';
                    }
                };
                if (!hasRealBookmarks && typeof loadFaviconWithFallback === 'function') {
                    fallbackToResolver();
                } else {
                    img.onload = () => {
                        img.onload = null;
                        if (img.naturalWidth <= 16 && img.naturalHeight <= 16) {
                            fallbackToResolver();
                        }
                    };
                    img.onerror = () => {
                        img.onload = null;
                        img.onerror = null;
                        fallbackToResolver();
                    };
                    img.src = getFaviconUrl(node.url);
                }
                a.appendChild(img);

                if (node.title) {
                    const span = document.createElement('span');
                    span.className = 'chromeBookmarkTitle';
                    span.textContent = node.title;
                    a.appendChild(span);
                } else {
                    a.style.padding = '0 7px';
                }
                previewTrack.appendChild(a);
            } else {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'chromeBookmarkItem chromeBookmarkFolderBtn';

                const span = document.createElement('span');
                span.className = 'chromeBookmarkTitle';
                span.textContent = node.title || 'Folder';
                btn.appendChild(span);
                previewTrack.appendChild(btn);
            }
        });
    }

    function loadPreviewBookmarks() {
        if (typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.getTree) {
            chrome.bookmarks.getTree((tree) => {
                if (chrome.runtime && chrome.runtime.lastError) {
                    renderPreviewItems([]);
                    return;
                }
                const rootChildren = (tree && tree[0] && tree[0].children) ? tree[0].children : [];
                const barNode = rootChildren.find(n => n.id === '1') ||
                    rootChildren.find(n => /bookmarks bar/i.test(n.title || '')) ||
                    rootChildren[0];
                renderPreviewItems((barNode && barNode.children) ? barNode.children : []);
            });
        } else {
            renderPreviewItems([]);
        }
    }

    function bindColumnGroup(groupId, dataAttr, storageKey, activeValue) {
        const group = document.getElementById(groupId);
        if (!group) return;
        const btns = group.querySelectorAll('.bookmarksBarOptionBtn');
        btns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset[dataAttr] === activeValue);
            if (!btn._hasOptionListener) {
                btn._hasOptionListener = true;
                btn.addEventListener('click', () => {
                    btns.forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    localStorage.setItem(storageKey, JSON.stringify(btn.dataset[dataAttr]));
                    syncPreviewClasses();
                    if (typeof populateImportExportField === 'function') populateImportExportField();
                });
            }
        });
    }

    function initBookmarksBarSettingsControls() {
        if (typeof setupSettingToggle === 'function') {
            setupSettingToggle('showChromeBookmarksBarCheckbox', 'showChromeBookmarksBar', 'on');
            setupSettingToggle('centerChromeBookmarksBarCheckbox', 'centerChromeBookmarksBar', 'on');
            setupSettingToggle('hideChromeBookmarksBarTextCheckbox', 'hideChromeBookmarksBarText', 'off');
        }

        ['showChromeBookmarksBarCheckbox', 'centerChromeBookmarksBarCheckbox', 'hideChromeBookmarksBarTextCheckbox'].forEach(id => {
            const el = document.getElementById(id);
            if (el && !el._hasPreviewListener) {
                el._hasPreviewListener = true;
                el.addEventListener('change', syncPreviewClasses);
            }
        });

        const centerRow = document.getElementById('centerBookmarksBarToggleRow');
        const alignNotice = document.getElementById('bookmarksBarAlignNotice');
        const barModeBtn = document.querySelector('#bookmarksBarShapeGroup .bookmarksBarOptionBtn[data-shape="bar"]');
        if (centerRow && !centerRow._hasDisabledNoticeListener) {
            centerRow._hasDisabledNoticeListener = true;
            let hoverStopTimer = null;
            let lastHoverX = null;
            let lastHoverY = null;

            const cancelHoverStop = () => {
                if (hoverStopTimer) {
                    clearTimeout(hoverStopTimer);
                    hoverStopTimer = null;
                }
            };

            const showAlignHint = () => {
                if (getShape() === 'bar' || !isSettingOn('showChromeBookmarksBar', true)) return;
                if (alignNotice) {
                    alignNotice.textContent = 'Alignment can only be changed in Bar mode — Notch and Island are always centered.';
                    alignNotice.classList.remove('hidden');
                }
                if (barModeBtn) {
                    barModeBtn.classList.add('bar-mode-highlight');
                }
            };

            const hideAlignHint = () => {
                cancelHoverStop();
                lastHoverX = null;
                lastHoverY = null;
                if (alignNotice) {
                    alignNotice.classList.add('hidden');
                    alignNotice.textContent = '';
                }
                if (barModeBtn) {
                    barModeBtn.classList.remove('bar-mode-highlight');
                }
            };

            const scheduleHoverStop = (e) => {
                if (getShape() === 'bar' || !isSettingOn('showChromeBookmarksBar', true)) return;
                if (alignNotice && !alignNotice.classList.contains('hidden')) return;
                if (hoverStopTimer && lastHoverX !== null && Math.hypot(e.clientX - lastHoverX, e.clientY - lastHoverY) < 2) {
                    return;
                }
                cancelHoverStop();
                lastHoverX = e.clientX;
                lastHoverY = e.clientY;
                hoverStopTimer = setTimeout(() => {
                    hoverStopTimer = null;
                    showAlignHint();
                }, 120);
            };

            centerRow.addEventListener('mouseenter', scheduleHoverStop);
            centerRow.addEventListener('mousemove', scheduleHoverStop);
            centerRow.addEventListener('mouseleave', hideAlignHint);
            centerRow.addEventListener('click', (e) => {
                if (getShape() === 'bar') return;
                e.preventDefault();
                e.stopPropagation();
            });
        }

        bindColumnGroup('bookmarksBarShapeGroup', 'shape', 'chromeBookmarksBarShape', getShape());
        bindColumnGroup('bookmarksBarThemeGroup', 'theme', 'chromeBookmarksBarTheme', getTheme());
        bindColumnGroup('bookmarksBarStyleGroup', 'material', 'chromeBookmarksBarMaterial', getMaterial());
        bindColumnGroup('bookmarksBarBorderGroup', 'border', 'chromeBookmarksBarBorder', getBorder());

        const scaleSlider = document.getElementById('bookmarksBarScaleSlider');
        const scaleOutput = document.getElementById('bookmarksBarScaleValue');
        const currentScale = getScale();
        const currentPercent = Math.round(currentScale * 100);
        if (scaleSlider) scaleSlider.value = currentPercent;
        if (scaleOutput) scaleOutput.textContent = `Current: ${currentPercent}%`;
        if (scaleSlider && !scaleSlider._hasScaleListener) {
            scaleSlider._hasScaleListener = true;
            scaleSlider.addEventListener('input', () => {
                const pct = parseInt(scaleSlider.value, 10) || 100;
                const nextScale = Math.min(1.5, Math.max(0.75, pct / 100));
                if (scaleOutput) scaleOutput.textContent = `Current: ${pct}%`;
                localStorage.setItem('chromeBookmarksBarScale', JSON.stringify(nextScale));
                syncPreviewClasses();
                if (typeof populateImportExportField === 'function') populateImportExportField();
            });
        }

        syncPreviewClasses();
    }

    window.refreshBookmarksBarSettingsPage = () => {
        initBookmarksBarSettingsControls();
        loadPreviewBookmarks();
    };

    const barSettingKeys = new Set([
        'showChromeBookmarksBar',
        'centerChromeBookmarksBar',
        'hideChromeBookmarksBarText',
        'showChromeBookmarksBarText',
        'chromeBookmarksBarShape',
        'chromeBookmarksBarTheme',
        'chromeBookmarksBarMaterial',
        'chromeBookmarksBarBorder',
        'chromeBookmarksBarScale',
        'selectedBackground',
        'customBackgroundUrl'
    ]);

    window.addEventListener('storage', (e) => {
        if (!e.key || barSettingKeys.has(e.key)) {
            initBookmarksBarSettingsControls();
            if (typeof populateImportExportField === 'function') populateImportExportField();
        }
    });

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            initBookmarksBarSettingsControls();
            if (typeof populateImportExportField === 'function') populateImportExportField();
        }
    });

    if (window.matchMedia) {
        const lightMediaQuery = window.matchMedia('(prefers-color-scheme: light)');
        if (lightMediaQuery.addEventListener) {
            lightMediaQuery.addEventListener('change', () => syncPreviewClasses());
        }
    }

    initBookmarksBarSettingsControls();
    loadPreviewBookmarks();
})();
