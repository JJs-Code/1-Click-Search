// Chrome Bookmarks Bar Controller (New Tab Page Only)
// Renders a centered bookmarks bar at the top of main.html using Chrome's Bookmarks and Favicon APIs.
// Supports nested folder dropdowns, narrow-window overflow ("»"), live bookmark sync, and General Settings toggles.
(function() {
    const barEl = document.getElementById('chromeBookmarksBar');
    const trackEl = document.getElementById('chromeBookmarksTrack');
    const overflowBtn = document.getElementById('chromeBookmarksOverflowBtn');
    if (!barEl || !trackEl || !overflowBtn) return;

    let bookmarksBarNodes = [];
    let bookmarksBarId = '1';
    let overflowNodes = [];
    let openMenus = [];
    let openRootTrigger = null;
    let reloadTimer = null;
    let resizeRaf = null;
    let isDraggingBookmark = false;
    let activeContextMenus = [];

    /** Reads a boolean ('on'/'off') toggle from localStorage with an optional default. */
    function isSettingEnabled(key, defaultOn = true) {
        const raw = localStorage.getItem(key);
        if (raw === null) return defaultOn;
        return raw !== '"off"' && raw !== 'off';
    }

    /** Updates root classes and notifies layout sizing when the bar or its labels are toggled. */
    function syncBarSettingsClasses() {
        const barEnabled = isSettingEnabled('showChromeBookmarksBar', true);
        const barCentered = isSettingEnabled('centerChromeBookmarksBar', true);
        const hideTextRaw = localStorage.getItem('hideChromeBookmarksBarText');
        const textHidden = hideTextRaw !== null
            ? (hideTextRaw === '"on"' || hideTextRaw === 'on')
            : !isSettingEnabled('showChromeBookmarksBarText', true);
        const shouldHideBar = !barEnabled || bookmarksBarNodes.length === 0;

        document.documentElement.classList.toggle('no-chrome-bookmarks-bar', shouldHideBar);
        if (document.body) {
            document.body.classList.toggle('no-chrome-bookmarks-bar', shouldHideBar);
        }

        document.documentElement.classList.toggle('hide-chrome-bookmarks-bar-text', textHidden);
        if (document.body) {
            document.body.classList.toggle('hide-chrome-bookmarks-bar-text', textHidden);
        }

        const validBorders = ['none', 'solid', 'liquid'];
        let barBorder = 'none';
        const rawBarBorder = localStorage.getItem('chromeBookmarksBarBorder');
        if (rawBarBorder !== null) {
            try { barBorder = JSON.parse(rawBarBorder); } catch(e) { barBorder = rawBarBorder; }
        }
        if (barBorder === 'off') barBorder = 'none';
        else if (barBorder === 'on') barBorder = 'liquid';
        if (!validBorders.includes(barBorder)) barBorder = 'none';

        validBorders.forEach(b => {
            const cls = `bookmarks-bar-border-${b}`;
            document.documentElement.classList.toggle(cls, b === barBorder);
            if (document.body) {
                document.body.classList.toggle(cls, b === barBorder);
            }
        });

        const validShapes = ['bar', 'notch', 'island'];
        let barShape = null;
        const rawBarShape = localStorage.getItem('chromeBookmarksBarShape');
        if (rawBarShape !== null) {
            try { barShape = JSON.parse(rawBarShape); } catch(e) { barShape = rawBarShape; }
        }
        if (!barShape) {
            let legacyStyle = 'bar';
            const rawLegacyStyle = localStorage.getItem('chromeBookmarksBarStyle');
            if (rawLegacyStyle !== null) {
                try { legacyStyle = JSON.parse(rawLegacyStyle); } catch(e) { legacyStyle = rawLegacyStyle; }
            }
            if (legacyStyle === 'classic' || legacyStyle === 'bar') barShape = 'bar';
            else if (legacyStyle === 'dynamic-island' || legacyStyle === 'notch') barShape = 'notch';
            else if (rawLegacyStyle !== null) barShape = 'island';
            else barShape = 'bar';
        }
        if (!validShapes.includes(barShape)) barShape = 'bar';

        validShapes.forEach(s => {
            const cls = `bookmarks-bar-shape-${s}`;
            document.documentElement.classList.toggle(cls, s === barShape);
            if (document.body) {
                document.body.classList.toggle(cls, s === barShape);
            }
        });

        // Only Bar mode supports left alignment; Notch and Island are always centered
        const isLeftAligned = !barCentered && barShape === 'bar';
        document.documentElement.classList.toggle('left-align-chrome-bookmarks-bar', isLeftAligned);
        if (document.body) {
            document.body.classList.toggle('left-align-chrome-bookmarks-bar', isLeftAligned);
        }

        const validThemes = ['default', 'light', 'dark'];
        let barTheme = 'default';
        const rawBarTheme = localStorage.getItem('chromeBookmarksBarTheme');
        if (rawBarTheme !== null) {
            try { barTheme = JSON.parse(rawBarTheme); } catch(e) { barTheme = rawBarTheme; }
        }
        if (barTheme === 'frosted-light') barTheme = 'light';
        else if (barTheme === 'frosted-dark') barTheme = 'dark';
        if (!validThemes.includes(barTheme)) barTheme = 'default';

        validThemes.forEach(t => {
            const cls = `bookmarks-bar-theme-${t}`;
            document.documentElement.classList.toggle(cls, t === barTheme);
            if (document.body) {
                document.body.classList.toggle(cls, t === barTheme);
            }
        });

        const validMaterials = ['solid', 'frosted', 'liquid-glass'];
        let barMaterial = null;
        const rawBarMat = localStorage.getItem('chromeBookmarksBarMaterial');
        if (rawBarMat !== null) {
            try { barMaterial = JSON.parse(rawBarMat); } catch(e) { barMaterial = rawBarMat; }
        }
        if (!barMaterial) {
            let legacyTheme = 'solid';
            if (rawBarTheme !== null) {
                try { legacyTheme = JSON.parse(rawBarTheme); } catch(e) { legacyTheme = rawBarTheme; }
            }
            if (legacyTheme === 'default' || legacyTheme === 'light' || legacyTheme === 'dark') barMaterial = 'solid';
            else if (legacyTheme === 'frosted-light' || legacyTheme === 'frosted-dark' || legacyTheme === 'glass') barMaterial = 'frosted';
            else if (validMaterials.includes(legacyTheme)) barMaterial = legacyTheme;
            else barMaterial = 'solid';
        }
        if (barMaterial === 'glass') barMaterial = 'frosted';
        if (!validMaterials.includes(barMaterial)) barMaterial = 'solid';

        validMaterials.forEach(m => {
            const cls = `bookmarks-bar-material-${m}`;
            document.documentElement.classList.toggle(cls, m === barMaterial);
            if (document.body) {
                document.body.classList.toggle(cls, m === barMaterial);
            }
        });

        let barScale = 1;
        const rawBarScale = localStorage.getItem('chromeBookmarksBarScale');
        if (rawBarScale !== null) {
            try { barScale = parseFloat(JSON.parse(rawBarScale)); } catch(e) { barScale = parseFloat(rawBarScale); }
        }
        if (Number.isNaN(barScale)) barScale = 1;
        barScale = Math.min(1.5, Math.max(0.75, barScale));
        document.documentElement.style.setProperty('--bookmarks-bar-scale', String(barScale));

        const applyAutoGlassTheme = (tone) => {
            document.documentElement.classList.toggle('bookmarks-bar-auto-light', tone === 'auto-light');
            document.documentElement.classList.toggle('bookmarks-bar-auto-dark', tone === 'auto-dark');
            if (document.body) {
                document.body.classList.toggle('bookmarks-bar-auto-light', tone === 'auto-light');
                document.body.classList.toggle('bookmarks-bar-auto-dark', tone === 'auto-dark');
            }
        };

        if (typeof resolveAutomaticGlassTheme === 'function') {
            const reqId = (syncBarSettingsClasses._glassReqId = (syncBarSettingsClasses._glassReqId || 0) + 1);
            const bgEl = document.getElementById('backgroundImage');
            resolveAutomaticGlassTheme(bgEl, barTheme, barMaterial, (tone) => {
                if (syncBarSettingsClasses._glassReqId !== reqId) return;
                applyAutoGlassTheme(tone);
            });
        } else {
            applyAutoGlassTheme(null);
        }

        window.dispatchEvent(new CustomEvent('chromeBookmarksBarVisibilityChanged'));
    }

    /** Builds a Chrome MV3 /_favicon/ URL for the given bookmark URL. */
    function getChromeFaviconUrl(pageUrl) {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
            return `${chrome.runtime.getURL('_favicon/')}?pageUrl=${encodeURIComponent(pageUrl)}&size=32`;
        }
        return 'icons/globe-blue.svg';
    }

    /** Creates the folder SVG icon used for bookmark folders. */
    function createFolderSvg() {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('class', 'chromeBookmarkFolderIcon');
        svg.setAttribute('aria-hidden', 'true');

        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', 'M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z');
        svg.appendChild(path);
        return svg;
    }

    /** Creates the chevron SVG used for nested folders inside dropdown menus. */
    function createChevronSvg() {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('class', 'chromeBookmarkSubmenuArrow');
        svg.setAttribute('aria-hidden', 'true');

        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', 'M9 6l6 6-6 6z');
        svg.appendChild(path);
        return svg;
    }

    /** Lazily computes a pixel signature of Chrome's generic default globe from /_favicon/ so we can detect missing icons. */
    let defaultGlobeSignaturePromise = null;
    function getImageSignature(imgEl) {
        try {
            const canvas = document.createElement('canvas');
            canvas.width = 16;
            canvas.height = 16;
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;
            ctx.drawImage(imgEl, 0, 0, 16, 16);
            return canvas.toDataURL();
        } catch (e) {
            return null;
        }
    }

    function getDefaultChromeGlobeSignature() {
        if (!defaultGlobeSignaturePromise) {
            defaultGlobeSignaturePromise = new Promise((resolve) => {
                const probe = new Image();
                probe.onload = () => resolve(getImageSignature(probe));
                probe.onerror = () => resolve(null);
                probe.src = getChromeFaviconUrl('https://nonexistent-favicon-probe.invalid');
            });
        }
        return defaultGlobeSignaturePromise;
    }

    /** Creates a favicon <img> element backed by Chrome's /_favicon/ endpoint, falling back to loadFaviconWithFallback / icons/globe-blue.svg. */
    function createFaviconImg(url) {
        const img = document.createElement('img');
        img.className = 'chromeBookmarkIcon';
        img.alt = '';

        const applyMonochromeTone = () => {
            if (!img.complete || img.naturalWidth === 0 || (img.src && img.src.includes('globe-blue.svg'))) return;
            if (typeof detectMonochromeFaviconTone !== 'function') return;
            const tone = detectMonochromeFaviconTone(img, url);
            img.classList.toggle('chromeBookmarkIconInvertDark', tone === 'dark');
            img.classList.toggle('chromeBookmarkIconInvertLight', tone === 'light');
            img.classList.toggle('chromeBookmarkIconInvertHueDark', tone === 'dark-color');
            img.classList.toggle('chromeBookmarkIconInvertHueLight', tone === 'light-color');
        };
        img.addEventListener('load', applyMonochromeTone);

        const fallbackToExtensionResolver = () => {
            if (typeof loadFaviconWithFallback === 'function' && typeof placeholderSvg !== 'undefined') {
                loadFaviconWithFallback(img, url, 32, placeholderSvg);
            } else {
                img.src = 'icons/globe-blue.svg';
            }
        };

        img.onload = () => {
            img.onload = null;
            getDefaultChromeGlobeSignature().then((defaultSig) => {
                if (defaultSig && getImageSignature(img) === defaultSig) {
                    img.classList.remove(
                        'chromeBookmarkIconInvertDark',
                        'chromeBookmarkIconInvertLight',
                        'chromeBookmarkIconInvertHueDark',
                        'chromeBookmarkIconInvertHueLight'
                    );
                    fallbackToExtensionResolver();
                }
            });
        };
        img.onerror = () => {
            img.onload = null;
            img.onerror = null;
            fallbackToExtensionResolver();
        };
        img.src = getChromeFaviconUrl(url);
        return img;
    }

    /** Returns true if `target` is inside any open custom context menu or submenu. */
    function isInsideContextMenus(target) {
        return Boolean(target) && activeContextMenus.some(entry => entry.menuEl.contains(target));
    }

    /** Closes open custom bookmarks context menus from `fromLevel` (default 0 = all). */
    function closeContextMenu(fromLevel = 0) {
        for (let i = activeContextMenus.length - 1; i >= fromLevel; i--) {
            const entry = activeContextMenus[i];
            if (entry.menuEl && entry.menuEl.parentNode) {
                entry.menuEl.remove();
            }
            if (entry.triggerEl) {
                entry.triggerEl.classList.remove('active');
                entry.triggerEl.setAttribute('aria-expanded', 'false');
            }
            activeContextMenus.pop();
        }
    }

    /** Opens a Settings tab at `#general` (focusing an existing Settings tab if already open). */
    function openGeneralSettingsTab() {
        const targetUrl = 'settings.html#bookmarks-bar';
        if (typeof chrome !== 'undefined' && chrome.tabs && chrome.runtime && chrome.runtime.getURL) {
            const settingsBaseUrl = chrome.runtime.getURL('settings.html');
            const fullTargetUrl = chrome.runtime.getURL(targetUrl);
            chrome.tabs.query({}, (tabs) => {
                const existingTab = tabs && tabs.find(t => {
                    const tabUrl = t.url || t.pendingUrl || '';
                    return tabUrl.startsWith(settingsBaseUrl) || t.title === 'Settings: 1 Click Search';
                });
                if (existingTab) {
                    chrome.tabs.update(existingTab.id, { url: fullTargetUrl, active: true });
                    if (existingTab.windowId && chrome.windows) {
                        chrome.windows.update(existingTab.windowId, { focused: true });
                    }
                } else {
                    window.open(targetUrl, '_blank');
                }
            });
        } else {
            window.open(targetUrl, '_blank');
        }
    }

    /** Shows a native-styled modal dialog to create a folder, rename a folder, or edit a bookmark. */
    function showBookmarkPromptDialog({ title, fields, confirmLabel = 'Save', onConfirm }) {
        const existing = document.getElementById('nativeBookmarkEditDialog');
        if (existing) existing.remove();

        const dialog = document.createElement('dialog');
        dialog.id = 'nativeBookmarkEditDialog';
        dialog.className = 'nativeSystemDialog';

        const titleEl = document.createElement('p');
        titleEl.className = 'nativeDialogTitle';
        titleEl.textContent = title;
        dialog.appendChild(titleEl);

        const inputs = [];
        fields.forEach((f) => {
            if (f.label) {
                const labelEl = document.createElement('p');
                labelEl.className = 'nativeDialogBody';
                labelEl.style.marginBottom = '4px';
                labelEl.textContent = f.label;
                dialog.appendChild(labelEl);
            }
            const input = document.createElement('input');
            input.type = f.type || 'text';
            input.className = 'nativeDialogInput';
            input.value = f.value || '';
            input.placeholder = f.placeholder || '';
            input.autocomplete = 'off';
            dialog.appendChild(input);
            inputs.push(input);
        });

        const actions = document.createElement('div');
        actions.className = 'nativeDialogActions';
        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'nativeDialogBtn nativeDialogBtnConfirm';
        confirmBtn.textContent = confirmLabel;
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'nativeDialogBtn nativeDialogBtnCancel';
        cancelBtn.textContent = 'Cancel';
        actions.appendChild(confirmBtn);
        actions.appendChild(cancelBtn);
        dialog.appendChild(actions);

        document.body.appendChild(dialog);

        const cleanup = () => {
            if (dialog.open) dialog.close();
            dialog.remove();
        };

        const submit = () => {
            const values = inputs.map(inp => inp.value.trim());
            const result = onConfirm(values);
            if (result !== false) {
                cleanup();
            }
        };

        cancelBtn.addEventListener('click', cleanup);
        confirmBtn.addEventListener('click', submit);
        inputs.forEach(inp => {
            inp.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    submit();
                }
            });
        });
        dialog.addEventListener('cancel', (e) => {
            e.preventDefault();
            cleanup();
        });

        dialog.showModal();
        if (inputs[0]) {
            inputs[0].focus();
            inputs[0].select();
        }
    }

    const CONTEXT_ICON_PATHS = {
        'new-folder': 'M20 6h-8l-2-2H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-1 8h-3v3h-2v-3h-3v-2h3V9h2v3h3v2z',
        'open-new-tab': 'M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
        'copy': 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
        'bookmarks-bar': 'M5 21c-1.1 0-2-.9-2-2V5c0-1.1.9-2 2-2h14c1.1 0 2 .9 2 2v14c0 1.1-.9 2-2 2H5zm0-13h14V5H5v3zm14 2H5v9h14v-9z',
        'align-left': 'M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z',
        'align-center': 'M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z',
        'text': 'M10.9 4 5.2 19h2.3l1.35-3.6h6.3L16.5 19h2.3L13.1 4h-2.2zm-1.3 9.3L12 6.9l2.4 6.4H9.6z',
        'text-off': 'M2.81 2.81 1.39 4.22l18.39 18.39 1.41-1.41L2.81 2.81zM10.9 4 9.69 7.19l1.6 1.6L12 6.9l2.4 6.4h1.4l1.75 1.35L13.1 4h-2.2zM8.31 10.81 5.2 19h2.3l1.35-3.6h4.05l-2.1-2.1H9.6l.34-.86-1.63-1.63z',
        'settings': 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
        'bookmarks': 'M19 18l2 1V3c0-1.1-.9-2-2-2H8.99C7.89 1 7 1.9 7 3h10c1.1 0 2 .9 2 2v13zM15 5H5c-1.1 0-2 .9-2 2v16l7-3 7 3V7c0-1.1-.9-2-2-2z',
        'reload': 'M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
        'hide': 'M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46A11.804 11.804 0 0 0 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78 3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z',
        'edit': 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
        'delete': 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z'
    };

    function createContextIconSvg(iconName) {
        const d = CONTEXT_ICON_PATHS[iconName];
        if (!d) return null;
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('class', 'chromeBookmarkContextIcon');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', d);
        svg.appendChild(path);
        return svg;
    }

    /** Builds a custom context menu DOM element at the specified nesting `level`. */
    function createContextMenuElement(items, level) {
        const menu = document.createElement('div');
        if (level === 0) {
            menu.id = 'chromeBookmarkContextMenu';
        }
        menu.className = 'chromeBookmarkDropdown chromeBookmarkContextMenu' + (level > 0 ? ' chromeBookmarkContextSubmenu' : '');
        menu.setAttribute('role', 'menu');
        menu.style.zIndex = String(750 + level);

        menu.addEventListener('click', (e) => {
            e.stopPropagation();
        });
        menu.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });

        items.forEach((item) => {
            if (item.separator) {
                const sep = document.createElement('div');
                sep.className = 'chromeBookmarkContextSeparator';
                sep.setAttribute('role', 'separator');
                menu.appendChild(sep);
                return;
            }
            const btn = document.createElement('button');
            btn.type = 'button';
            const hasSubmenu = Array.isArray(item.submenu);
            btn.className = 'chromeBookmarkDropdownItem'
                + (item.danger ? ' chromeBookmarkContextDanger' : '')
                + (hasSubmenu ? ' chromeBookmarkContextSubmenuTrigger' : '');
            if (item.icon) {
                const iconEl = createContextIconSvg(item.icon);
                if (iconEl) btn.appendChild(iconEl);
            }
            const labelSpan = document.createElement('span');
            labelSpan.className = 'chromeBookmarkDropdownTitle';
            labelSpan.textContent = item.label;
            btn.appendChild(labelSpan);
            btn.setAttribute('role', 'menuitem');

            if (hasSubmenu) {
                btn.setAttribute('aria-haspopup', 'true');
                btn.setAttribute('aria-expanded', 'false');
                btn.appendChild(createChevronSvg());

                const ensureSubmenuOpen = () => {
                    const currentAtNext = activeContextMenus[level + 1];
                    if (currentAtNext && currentAtNext.triggerEl === btn) return;
                    openContextSubmenu(item.submenu, btn, menu, level + 1);
                };

                btn.addEventListener('mouseenter', ensureSubmenuOpen);
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    ensureSubmenuOpen();
                });
            } else {
                btn.addEventListener('mouseenter', () => {
                    closeContextMenu(level + 1);
                });
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    closeContextMenu();
                    if (typeof item.onClick === 'function') {
                        item.onClick();
                    }
                });
            }
            menu.appendChild(btn);
        });

        return menu;
    }

    /** Opens a nested context submenu positioned next to its `triggerEl` inside `parentMenuEl`. */
    function openContextSubmenu(items, triggerEl, parentMenuEl, level) {
        closeContextMenu(level);

        const submenu = createContextMenuElement(items, level);
        document.body.appendChild(submenu);
        triggerEl.classList.add('active');
        triggerEl.setAttribute('aria-expanded', 'true');
        activeContextMenus.push({ menuEl: submenu, triggerEl });

        const pageZoom = getPageZoom();
        const margin = 8;
        const vw = window.innerWidth / pageZoom;
        const vh = window.innerHeight / pageZoom;
        const parentRect = parentMenuEl.getBoundingClientRect();
        const triggerRect = triggerEl.getBoundingClientRect();
        const subRect = submenu.getBoundingClientRect();
        const subW = subRect.width / pageZoom;
        const subH = subRect.height / pageZoom;

        let left = (parentRect.right / pageZoom) + 2;
        if (left + subW > vw - margin) {
            left = (parentRect.left / pageZoom) - subW - 2;
        }
        left = Math.max(margin, left);

        let top = (triggerRect.top / pageZoom) - 6;
        if (top + subH > vh - margin) {
            top = Math.max(margin, vh - subH - margin);
        }
        top = Math.max(margin, top);

        submenu.style.left = `${left}px`;
        submenu.style.top = `${top}px`;
    }

    /** Opens a custom context menu at `(clientX, clientY)` with the provided `items` array. */
    function openContextMenu(clientX, clientY, items) {
        closeContextMenu();

        const menu = createContextMenuElement(items, 0);
        document.body.appendChild(menu);
        activeContextMenus.push({ menuEl: menu, triggerEl: null });

        const pageZoom = getPageZoom();
        const margin = 8;
        const vw = window.innerWidth / pageZoom;
        const vh = window.innerHeight / pageZoom;
        const rect = menu.getBoundingClientRect();
        const menuW = rect.width / pageZoom;
        const menuH = rect.height / pageZoom;

        let left = clientX / pageZoom;
        let top = clientY / pageZoom;
        if (left + menuW > vw - margin) left = Math.max(margin, vw - menuW - margin);
        if (top + menuH > vh - margin) top = Math.max(margin, vh - menuH - margin);
        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;
    }

    /** Copies `text` to the clipboard with a textarea fallback. */
    function copyTextToClipboard(text) {
        if (!text) return;
        const fallbackCopy = () => {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); } catch (err) {}
            ta.remove();
        };
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).catch(fallbackCopy);
        } else {
            fallbackCopy();
        }
    }

    /** Returns true when the extension is loaded unpacked in Developer Mode (no store update_url). */
    function isDevUnpackedExtension() {
        if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.getManifest) {
            return false;
        }
        try {
            const manifest = chrome.runtime.getManifest();
            return Boolean(manifest && !manifest.update_url && typeof chrome.runtime.reload === 'function');
        } catch (err) {
            return false;
        }
    }

    /** Builds the context menu items for the Bookmarks Bar configuration/actions menu. */
    function buildEmptyBarContextItems() {
        const isCentered = isSettingEnabled('centerChromeBookmarksBar', true);
        const isBarShape = document.documentElement.classList.contains('bookmarks-bar-shape-bar');
        const hideTextRaw = localStorage.getItem('hideChromeBookmarksBarText');
        const namesHidden = hideTextRaw !== null
            ? (hideTextRaw === '"on"' || hideTextRaw === 'on')
            : !isSettingEnabled('showChromeBookmarksBarText', true);
        const menuItems = [
            {
                label: 'New folder',
                icon: 'new-folder',
                onClick: () => {
                    showBookmarkPromptDialog({
                        title: 'New folder',
                        fields: [{ label: 'Name', value: 'New folder', placeholder: 'Folder name' }],
                        confirmLabel: 'Create',
                        onConfirm: ([name]) => {
                            if (!name) return false;
                            if (typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.create) {
                                chrome.bookmarks.create({ parentId: bookmarksBarId, title: name }, () => {
                                    scheduleBookmarksReload();
                                });
                            }
                        }
                    });
                }
            }
        ];

        if (isBarShape) {
            menuItems.push({
                label: isCentered ? 'Justify left' : 'Center justify',
                icon: isCentered ? 'align-left' : 'align-center',
                onClick: () => {
                    const nextCenter = isCentered ? 'off' : 'on';
                    localStorage.setItem('centerChromeBookmarksBar', JSON.stringify(nextCenter));
                    syncBarSettingsClasses();
                    requestAnimationFrame(updateOverflowLayout);
                }
            });
        }

        menuItems.push(
            {
                label: namesHidden ? 'Show bookmark names' : 'Hide bookmark names',
                icon: namesHidden ? 'text' : 'text-off',
                onClick: () => {
                    const nextHide = namesHidden ? 'off' : 'on';
                    localStorage.setItem('hideChromeBookmarksBarText', JSON.stringify(nextHide));
                    localStorage.removeItem('showChromeBookmarksBarText');
                    syncBarSettingsClasses();
                    requestAnimationFrame(updateOverflowLayout);
                }
            },
            {
                label: 'Settings',
                icon: 'settings',
                onClick: openGeneralSettingsTab
            },
            {
                label: 'Bookmarks manager',
                icon: 'bookmarks',
                onClick: () => {
                    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
                        chrome.tabs.create({ url: 'chrome://bookmarks/' });
                    } else {
                        window.open('chrome://bookmarks/', '_blank');
                    }
                }
            }
        );

        if (isDevUnpackedExtension()) {
            menuItems.push({
                label: 'Reload extension',
                icon: 'reload',
                onClick: () => {
                    chrome.runtime.reload();
                }
            });
        }

        menuItems.push(
            {
                label: 'Hide bookmarks bar',
                icon: 'hide',
                danger: true,
                onClick: () => {
                    localStorage.setItem('showChromeBookmarksBar', JSON.stringify('off'));
                    syncBarSettingsClasses();
                    requestAnimationFrame(updateOverflowLayout);
                }
            }
        );

        return menuItems;
    }

    /** Opens the context menu for an empty area of the bookmarks bar. */
    function openEmptyBarContextMenu(e) {
        openContextMenu(e.clientX, e.clientY, buildEmptyBarContextItems());
    }

    /** Opens the context menu for an existing bookmark or folder node. */
    function openNodeContextMenu(e, node, isRoot = false) {
        const isFolder = !node.url;
        const menuItems = isFolder
            ? [
                {
                    label: 'New subfolder',
                    icon: 'new-folder',
                    onClick: () => {
                        closeDropdowns(0);
                        showBookmarkPromptDialog({
                            title: 'New subfolder',
                            fields: [{ label: 'Name', value: 'New folder', placeholder: 'Folder name' }],
                            confirmLabel: 'Create',
                            onConfirm: ([name]) => {
                                if (!name) return false;
                                if (typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.create) {
                                    chrome.bookmarks.create({ parentId: node.id, title: name }, () => {
                                        scheduleBookmarksReload();
                                    });
                                }
                            }
                        });
                    }
                },
                {
                    label: 'Rename',
                    icon: 'edit',
                    onClick: () => {
                        showBookmarkPromptDialog({
                            title: 'Rename folder',
                            fields: [{ label: 'Name', value: node.title || '', placeholder: 'Folder name' }],
                            onConfirm: ([newTitle]) => {
                                if (!newTitle) return false;
                                chrome.bookmarks.update(node.id, { title: newTitle }, () => {
                                    scheduleBookmarksReload();
                                });
                            }
                        });
                    }
                },
                {
                    label: 'Delete',
                    icon: 'delete',
                    danger: true,
                    onClick: () => {
                        const removeFolder = () => {
                            chrome.bookmarks.removeTree(node.id, () => scheduleBookmarksReload());
                        };
                        if (typeof showBrowserDeleteConfirm === 'function') {
                            showBrowserDeleteConfirm(removeFolder);
                        } else {
                            removeFolder();
                        }
                    }
                }
            ]
            : [
                {
                    label: 'Open in new tab',
                    icon: 'open-new-tab',
                    onClick: () => {
                        closeDropdowns(0);
                        if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
                            chrome.tabs.create({ url: node.url });
                        } else {
                            window.open(node.url, '_blank', 'noopener,noreferrer');
                        }
                    }
                },
                {
                    label: 'Copy URL',
                    icon: 'copy',
                    onClick: () => {
                        copyTextToClipboard(node.url);
                    }
                },
                {
                    label: 'Edit',
                    icon: 'edit',
                    onClick: () => {
                        showBookmarkPromptDialog({
                            title: 'Edit bookmark',
                            fields: [
                                { label: 'Name', value: node.title || '', placeholder: 'Bookmark name' },
                                { label: 'URL', type: 'url', value: node.url || '', placeholder: 'https://...' }
                            ],
                            onConfirm: ([newTitle, rawUrl]) => {
                                if (!rawUrl) return false;
                                let finalUrl = rawUrl;
                                if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(finalUrl)) {
                                    finalUrl = 'https://' + finalUrl;
                                }
                                try { new URL(finalUrl); } catch (err) { return false; }
                                chrome.bookmarks.update(node.id, { title: newTitle, url: finalUrl }, () => {
                                    scheduleBookmarksReload();
                                });
                            }
                        });
                    }
                },
                {
                    label: 'Delete',
                    icon: 'delete',
                    danger: true,
                    onClick: () => {
                        const removeBookmark = () => {
                            chrome.bookmarks.remove(node.id, () => scheduleBookmarksReload());
                        };
                        if (typeof showBrowserDeleteConfirm === 'function') {
                            showBrowserDeleteConfirm(removeBookmark);
                        } else {
                            removeBookmark();
                        }
                    }
                }
            ];

        if (isRoot) {
            menuItems.push(
                { separator: true },
                {
                    label: 'Bookmarks bar',
                    icon: 'bookmarks-bar',
                    submenu: buildEmptyBarContextItems()
                }
            );
        }

        openContextMenu(e.clientX, e.clientY, menuItems);
    }

    /** Closes all open folder/overflow dropdown menus from `fromLevel` (default 0 = all). */
    function closeDropdowns(fromLevel = 0) {
        for (let i = openMenus.length - 1; i >= fromLevel; i--) {
            const entry = openMenus[i];
            if (entry.menuEl && entry.menuEl.parentNode) {
                entry.menuEl.remove();
            }
            if (entry.triggerEl) {
                entry.triggerEl.classList.remove('active');
                entry.triggerEl.setAttribute('aria-expanded', 'false');
            }
            openMenus.pop();
        }
        if (fromLevel === 0) {
            openRootTrigger = null;
        }
    }

    /** Returns the active CSS zoom factor on <html> so fixed/rect coordinates stay aligned. */
    function getPageZoom() {
        return parseFloat(window.getComputedStyle(document.documentElement).zoom) || 1;
    }

    /** Positions a fixed dropdown menu within viewport bounds. */
    function positionDropdown(menuEl, anchorRect, isSubmenu) {
        const pageZoom = getPageZoom();
        const margin = 8;
        const vw = window.innerWidth / pageZoom;
        const vh = window.innerHeight / pageZoom;
        const menuRect = menuEl.getBoundingClientRect();
        const menuW = menuRect.width / pageZoom;
        const menuH = menuRect.height / pageZoom;
        const aLeft = anchorRect.left / pageZoom;
        const aRight = anchorRect.right / pageZoom;
        const aTop = anchorRect.top / pageZoom;
        const aBottom = anchorRect.bottom / pageZoom;

        let left;
        let top;
        if (isSubmenu) {
            left = aRight + 2;
            if (left + menuW > vw - margin) {
                left = aLeft - menuW - 2;
            }
            top = aTop - 4;
        } else {
            left = aLeft;
            if (left + menuW > vw - margin) {
                left = vw - menuW - margin;
            }
            top = aBottom + 4;
        }

        left = Math.max(margin, left);
        if (top + menuH > vh - margin) {
            top = Math.max(margin, vh - menuH - margin);
        }

        menuEl.style.left = `${left}px`;
        menuEl.style.top = `${top}px`;
    }

    /** Returns true if `targetId` is `draggedNode` itself or one of its descendant folders. */
    function isDescendantOrSelf(targetId, draggedNode) {
        if (!targetId || !draggedNode) return false;
        if (draggedNode.id === targetId) return true;
        if (!Array.isArray(draggedNode.children)) return false;
        return draggedNode.children.some(child => isDescendantOrSelf(targetId, child));
    }

    /**
     * Shared drag-and-drop router for both internal bookmarks-bar drags and external
     * side-column drags onto the bookmarks bar or its open folder dropdowns.
     */
    function createBarDragSession({ getEl, getNode, getPlaceholder, ensurePlaceholder, getSize, getGrabOffset, isExternal, isActive }) {
        const pageZoom = getPageZoom();
        let highlightedTarget = null;
        let hoverOpenTimer = null;
        let hoverFolderId = null;
        let lastHoverMoveX = null;
        let lastHoverMoveY = null;
        let hoverCloseTimer = null;
        let hoverCloseLevel = Infinity;
        let currentDropAction = null;

        function clearFolderHighlight() {
            if (highlightedTarget) {
                highlightedTarget.classList.remove('chromeBookmarkDropTarget');
                highlightedTarget = null;
            }
        }

        function cancelHoverOpen() {
            clearTimeout(hoverOpenTimer);
            hoverOpenTimer = null;
            hoverFolderId = null;
            lastHoverMoveX = null;
            lastHoverMoveY = null;
        }

        function cancelHoverClose() {
            clearTimeout(hoverCloseTimer);
            hoverCloseTimer = null;
            hoverCloseLevel = Infinity;
        }

        function scheduleHoverClose(level) {
            if (hoverCloseTimer && hoverCloseLevel <= level) return;
            cancelHoverClose();
            hoverCloseLevel = level;
            hoverCloseTimer = setTimeout(() => {
                hoverCloseTimer = null;
                const lvl = hoverCloseLevel;
                hoverCloseLevel = Infinity;
                if (!isActive()) return;
                closeDropdowns(lvl);
            }, 250);
        }

        function scheduleHoverOpen(folderNode, triggerEl, level, mx, my) {
            const alreadyOpen = openMenus[level] && openMenus[level].folderId === folderNode.id;
            if (alreadyOpen) {
                cancelHoverOpen();
                cancelHoverClose();
                return;
            }
            if (hoverFolderId === folderNode.id && lastHoverMoveX !== null) {
                const moved = Math.hypot(mx - lastHoverMoveX, my - lastHoverMoveY);
                if (moved < 2) return;
            }
            cancelHoverOpen();
            hoverFolderId = folderNode.id;
            lastHoverMoveX = mx;
            lastHoverMoveY = my;
            hoverOpenTimer = setTimeout(() => {
                hoverOpenTimer = null;
                if (!isActive()) return;
                cancelHoverClose();
                openDropdown(folderNode.children || [], triggerEl, level, folderNode.id);
            }, 65);
        }

        function movePlaceholderWithFlip(targetContainer, insertBeforeEl, isHorizontal) {
            const { elWidth, elHeight } = getSize();
            const placeholder = ensurePlaceholder
                ? ensurePlaceholder(isHorizontal, elWidth, elHeight)
                : getPlaceholder();
            if (!placeholder) return;
            const wasHidden = placeholder.style.display === 'none';
            if (!wasHidden && placeholder.parentNode === targetContainer && placeholder.nextElementSibling === insertBeforeEl) {
                return;
            }

            const selector = isHorizontal
                ? '.chromeBookmarkItem:not(.chromeBookmarkOverflowed):not(.is-dragged-item):not(.drag-placeholder)'
                : '.chromeBookmarkDropdownItem:not(.is-dragged-item):not(.drag-placeholder)';

            const siblings = [...targetContainer.querySelectorAll(selector)];
            const firstPos = new Map();
            siblings.forEach(sib => {
                const r = sib.getBoundingClientRect();
                firstPos.set(sib, isHorizontal ? r.left : r.top);
            });

            placeholder.style.display = '';
            if (insertBeforeEl && insertBeforeEl.parentNode === targetContainer) {
                targetContainer.insertBefore(placeholder, insertBeforeEl);
            } else {
                targetContainer.appendChild(placeholder);
            }

            siblings.forEach(sib => {
                const first = firstPos.get(sib);
                if (first === undefined) return;
                const r = sib.getBoundingClientRect();
                const last = isHorizontal ? r.left : r.top;
                const delta = (first - last) / pageZoom;
                if (Math.abs(delta) > 0.5) {
                    sib.style.transition = 'none';
                    sib.style.transform = isHorizontal ? `translateX(${delta}px)` : `translateY(${delta}px)`;
                    sib.offsetHeight;
                    sib.style.transition = 'transform 0.22s cubic-bezier(0.2, 0, 0, 1)';
                    sib.style.transform = '';
                    const onEnd = () => {
                        sib.style.transition = '';
                        sib.removeEventListener('transitionend', onEnd);
                    };
                    sib.addEventListener('transitionend', onEnd);
                }
            });
        }

        function isPointInRect(x, y, r) {
            return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
        }

        function update(mx, my) {
            clearFolderHighlight();
            currentDropAction = null;

            const el = getEl();
            const node = getNode();
            const { elWidth, elHeight } = getSize();
            const { grabOffsetX, grabOffsetY } = getGrabOffset(elWidth, elHeight);
            const barRect = barEl.getBoundingClientRect();

            // 1. Schedule closing (after 250ms) any open dropdowns the cursor has left
            let stayOpenCount = 0;
            let bridgeEntry = null;
            let bridgeLvl = -1;
            for (let lvl = openMenus.length - 1; lvl >= 0; lvl--) {
                const entry = openMenus[lvl];
                const mr = entry.menuEl.getBoundingClientRect();
                const tr = entry.triggerEl.getBoundingClientRect();

                if (isPointInRect(mx, my, mr)) {
                    stayOpenCount = lvl + 1;
                    break;
                }

                let onTriggerOrBridge = false;
                if (lvl === 0) {
                    const inTriggerDropX = mx >= tr.left + tr.width * 0.10 && mx <= tr.right - tr.width * 0.10;
                    onTriggerOrBridge = inTriggerDropX && my <= mr.top;
                } else {
                    const inTriggerDropY = my >= tr.top + tr.height * 0.10 && my <= tr.bottom - tr.height * 0.10;
                    const bridgeLeft = Math.min(tr.left, mr.left);
                    const bridgeRight = Math.max(tr.right, mr.right);
                    onTriggerOrBridge = inTriggerDropY && mx >= bridgeLeft && mx <= bridgeRight;
                    if (onTriggerOrBridge) {
                        bridgeEntry = openMenus[lvl - 1];
                        bridgeLvl = lvl - 1;
                    }
                }

                if (onTriggerOrBridge) {
                    stayOpenCount = lvl + 1;
                    break;
                }
            }

            if (stayOpenCount < openMenus.length) {
                scheduleHoverClose(stayOpenCount);
            } else {
                cancelHoverClose();
            }

            // 2. Enter a dropdown's vertical rail only when inside its bounds (or crossing the 2px bridge)
            let activeEntry = null;
            let activeLvl = -1;
            for (let lvl = openMenus.length - 1; lvl >= 0; lvl--) {
                if (isPointInRect(mx, my, openMenus[lvl].menuEl.getBoundingClientRect())) {
                    activeEntry = openMenus[lvl];
                    activeLvl = lvl;
                    break;
                }
            }
            if (!activeEntry && bridgeEntry) {
                activeEntry = bridgeEntry;
                activeLvl = bridgeLvl;
            }

            // External drags leave the bar when outside both the bar zone and all open dropdowns
            if (isExternal) {
                const inBarZone = mx >= barRect.left - 16 && mx <= barRect.right + 16 && my <= barRect.bottom + 18;
                if (!inBarZone && !activeEntry) {
                    return null;
                }
            }

            if (activeEntry) {
                const menuRect = activeEntry.menuEl.getBoundingClientRect();
                const minTop = (menuRect.top / pageZoom) + 4;
                const maxTop = Math.max(minTop, (menuRect.bottom / pageZoom) - elHeight - 4);
                const clampedTop = Math.min(Math.max((my - grabOffsetY) / pageZoom, minTop), maxTop);
                el.style.left = ((menuRect.left / pageZoom) + 6) + 'px';
                el.style.top = clampedTop + 'px';

                const rows = [...activeEntry.menuEl.querySelectorAll('.chromeBookmarkDropdownItem:not(.drag-placeholder)')];
                if (rows.length === 0) {
                    cancelHoverOpen();
                    if (activeEntry.folderId && !isDescendantOrSelf(activeEntry.folderId, node)) {
                        currentDropAction = { type: 'into', parentId: activeEntry.folderId, targetEl: activeEntry.triggerEl, rect: menuRect };
                    }
                    return currentDropAction;
                }

                if (mx >= menuRect.left && mx <= menuRect.right) {
                    for (const row of rows) {
                        const rowNode = row._bookmarkNode;
                        if (!rowNode || rowNode.url) continue;
                        const r = row.getBoundingClientRect();
                        if (my >= r.top + r.height * 0.10 && my <= r.bottom - r.height * 0.10) {
                            if (!isDescendantOrSelf(rowNode.id, node)) {
                                row.classList.add('chromeBookmarkDropTarget');
                                highlightedTarget = row;
                                currentDropAction = { type: 'into', parentId: rowNode.id, targetEl: row, rect: r };
                                scheduleHoverOpen(rowNode, row, activeLvl + 1, mx, my);
                            } else {
                                cancelHoverOpen();
                            }
                            return currentDropAction;
                        }
                    }
                }

                cancelHoverOpen();

                let insertBeforeRow = null;
                for (const row of rows) {
                    const r = row.getBoundingClientRect();
                    if (my < r.top + r.height / 2) {
                        insertBeforeRow = row;
                        break;
                    }
                }

                const targetParentId = activeEntry.folderId || bookmarksBarId;
                if (!isDescendantOrSelf(targetParentId, node)) {
                    const targetIndex = insertBeforeRow
                        ? insertBeforeRow._bookmarkNode.index
                        : (rows[rows.length - 1]._bookmarkNode.index + 1);
                    movePlaceholderWithFlip(activeEntry.menuEl, insertBeforeRow, false);
                    const ph = getPlaceholder();
                    currentDropAction = {
                        type: 'reorder',
                        parentId: targetParentId,
                        index: targetIndex,
                        rect: ph ? ph.getBoundingClientRect() : menuRect
                    };
                }
                return currentDropAction;
            }

            // 3. Snap internal bar bookmarks to Home Page side columns when dragged close enough
            if (!isExternal) {
                const bridge = window.OneClickBookmarksBridge;
                if (node && node.url && my > barRect.bottom + 36 && bridge && bridge.previewSideDrop) {
                    const sideHit = bridge.previewSideDrop(mx, my);
                    if (sideHit) {
                        cancelHoverOpen();
                        cancelHoverClose();
                        if (openMenus.length > 0) closeDropdowns(0);
                        const ph = getPlaceholder();
                        if (ph) ph.style.display = 'none';

                        const minTop = (sideHit.columnRect.top / pageZoom) + 8;
                        const maxTop = Math.max(minTop, (sideHit.columnRect.bottom / pageZoom) - elHeight - 8);
                        const clampedTop = Math.min(Math.max((my - grabOffsetY) / pageZoom, minTop), maxTop);
                        const colCenterLeft = ((sideHit.columnRect.left + sideHit.columnRect.width / 2) / pageZoom) - (elWidth / 2);
                        el.style.left = colCenterLeft + 'px';
                        el.style.top = clampedTop + 'px';
                        currentDropAction = { type: 'to-side', rect: sideHit.placeholderRect };
                        return currentDropAction;
                    }
                } else if (bridge && bridge.clearSideDrop) {
                    bridge.clearSideDrop();
                }
            }

            // 4. Root bookmarks bar horizontal rail (~55% lower than the bar)
            const minLeft = (barRect.left / pageZoom) + 4;
            const maxLeft = Math.max(minLeft, (barRect.right / pageZoom) - elWidth - 4);
            const clampedLeft = Math.min(Math.max((mx - grabOffsetX) / pageZoom, minLeft), maxLeft);
            const lockedBarTop = (barRect.top / pageZoom) + ((barRect.height / pageZoom) * 0.55);
            el.style.left = clampedLeft + 'px';
            el.style.top = lockedBarTop + 'px';

            const rootItems = [...trackEl.querySelectorAll('.chromeBookmarkItem:not(.chromeBookmarkOverflowed):not(.drag-placeholder)')];
            for (const item of rootItems) {
                const itemNode = item._bookmarkNode;
                if (!itemNode || itemNode.url) continue;
                const r = item.getBoundingClientRect();
                if (mx >= r.left + r.width * 0.10 && mx <= r.right - r.width * 0.10) {
                    if (!isDescendantOrSelf(itemNode.id, node)) {
                        item.classList.add('chromeBookmarkDropTarget');
                        highlightedTarget = item;
                        currentDropAction = { type: 'into', parentId: itemNode.id, targetEl: item, rect: r };
                        if (my <= barRect.bottom + 12) {
                            scheduleHoverOpen(itemNode, item, 0, mx, my);
                        } else {
                            cancelHoverOpen();
                        }
                    } else {
                        cancelHoverOpen();
                    }
                    return currentDropAction;
                }
            }

            cancelHoverOpen();

            let insertBeforeItem = null;
            for (const item of rootItems) {
                const r = item.getBoundingClientRect();
                if (mx < r.left + r.width / 2) {
                    insertBeforeItem = item;
                    break;
                }
            }

            const targetIndex = insertBeforeItem
                ? insertBeforeItem._bookmarkNode.index
                : (rootItems.length > 0 ? rootItems[rootItems.length - 1]._bookmarkNode.index + 1 : bookmarksBarNodes.length);
            movePlaceholderWithFlip(trackEl, insertBeforeItem, true);
            const ph = getPlaceholder();
            currentDropAction = {
                type: 'reorder',
                parentId: bookmarksBarId,
                index: targetIndex,
                rect: ph ? ph.getBoundingClientRect() : barRect
            };
            return currentDropAction;
        }

        return {
            update,
            getDropAction: () => currentDropAction,
            cleanup: () => {
                clearFolderHighlight();
                cancelHoverOpen();
                cancelHoverClose();
            }
        };
    }

    /** Attaches pointer-based drag-and-drop with FLIP sibling animation and smooth glide-to-slot. */
    function attachBookmarkDragSupport(el, node) {
        el.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            if (typeof chrome === 'undefined' || !chrome.bookmarks || !chrome.bookmarks.move) return;

            const startX = e.clientX;
            const startY = e.clientY;
            const pageZoom = getPageZoom();
            let dragStarted = false;
            let placeholder = null;
            let copyOriginEl = null;
            let originalParent = null;
            let originalNextSibling = null;
            let grabOffsetX = 0;
            let grabOffsetY = 0;
            let elWidth = 0;
            let elHeight = 0;

            const session = createBarDragSession({
                getEl: () => el,
                getNode: () => node,
                getPlaceholder: () => placeholder,
                getSize: () => ({ elWidth, elHeight }),
                getGrabOffset: () => ({ grabOffsetX, grabOffsetY }),
                isExternal: false,
                isActive: () => dragStarted
            });

            function clearElDragStyles(targetEl) {
                targetEl.style.position = '';
                targetEl.style.top = '';
                targetEl.style.left = '';
                targetEl.style.width = '';
                targetEl.style.height = '';
                targetEl.style.margin = '';
                targetEl.style.zIndex = '';
                targetEl.style.transition = '';
                targetEl.style.transform = '';
                targetEl.style.pointerEvents = '';
                targetEl.classList.remove('is-dragged-item', 'chromeBookmarkFloatingItem');
            }

            function flipContainerSiblings(container, mutateFn) {
                if (!container || !document.body.contains(container)) {
                    mutateFn();
                    return;
                }
                const isHorizontal = container === trackEl;
                const selector = isHorizontal
                    ? '.chromeBookmarkItem:not(.chromeBookmarkOverflowed):not(.is-dragged-item):not(.drag-placeholder)'
                    : '.chromeBookmarkDropdownItem:not(.is-dragged-item):not(.drag-placeholder)';
                const siblings = [...container.querySelectorAll(selector)];
                const firstPos = new Map();
                siblings.forEach(sib => {
                    const r = sib.getBoundingClientRect();
                    firstPos.set(sib, isHorizontal ? r.left : r.top);
                });

                mutateFn();

                siblings.forEach(sib => {
                    if (!sib.parentNode) return;
                    const first = firstPos.get(sib);
                    if (first === undefined) return;
                    const r = sib.getBoundingClientRect();
                    const last = isHorizontal ? r.left : r.top;
                    const delta = (first - last) / pageZoom;
                    if (Math.abs(delta) > 0.5) {
                        sib.style.transition = 'none';
                        sib.style.transform = isHorizontal ? `translateX(${delta}px)` : `translateY(${delta}px)`;
                        sib.offsetHeight;
                        sib.style.transition = 'transform 0.22s cubic-bezier(0.2, 0, 0, 1)';
                        sib.style.transform = '';
                        const onEnd = () => {
                            sib.style.transition = '';
                            sib.removeEventListener('transitionend', onEnd);
                        };
                        sib.addEventListener('transitionend', onEnd);
                    }
                });
            }

            function setCopyOriginVisible(show, animate = true) {
                if (show && originalParent && document.body.contains(originalParent)) {
                    if (!copyOriginEl) {
                        const insertFn = () => {
                            copyOriginEl = el.cloneNode(true);
                            copyOriginEl._bookmarkNode = node;
                            clearElDragStyles(copyOriginEl);
                            if (placeholder && placeholder.parentNode === originalParent) {
                                originalParent.insertBefore(copyOriginEl, placeholder);
                            } else if (originalNextSibling && originalNextSibling.parentNode === originalParent) {
                                originalParent.insertBefore(copyOriginEl, originalNextSibling);
                            } else {
                                originalParent.appendChild(copyOriginEl);
                            }
                        };
                        if (animate) flipContainerSiblings(originalParent, insertFn);
                        else insertFn();
                    }
                } else if (copyOriginEl) {
                    const parent = copyOriginEl.parentNode;
                    const removeFn = () => {
                        if (copyOriginEl && copyOriginEl.parentNode) copyOriginEl.remove();
                        copyOriginEl = null;
                    };
                    if (animate && parent) flipContainerSiblings(parent, removeFn);
                    else removeFn();
                }
            }

            function restoreElToOrigin() {
                if (copyOriginEl && copyOriginEl.parentNode) {
                    copyOriginEl.parentNode.insertBefore(el, copyOriginEl);
                    copyOriginEl.remove();
                    copyOriginEl = null;
                } else if (originalParent && document.body.contains(originalParent)) {
                    if (originalNextSibling && originalNextSibling.parentNode === originalParent) {
                        originalParent.insertBefore(el, originalNextSibling);
                    } else {
                        originalParent.appendChild(el);
                    }
                } else if (el.parentNode) {
                    el.remove();
                }
                clearElDragStyles(el);
            }

            function restorePlaceholderToOrigin() {
                if (!placeholder || !originalParent) return;
                placeholder.style.display = '';
                if (originalNextSibling && originalNextSibling.parentNode === originalParent) {
                    originalParent.insertBefore(placeholder, originalNextSibling);
                } else {
                    originalParent.appendChild(placeholder);
                }
            }

            function onCopyKeyChange(keyEvent) {
                if (dragStarted && keyEvent.key === 'Control') {
                    const copying = keyEvent.type === 'keydown';
                    document.body.classList.toggle('is-drag-copying', copying);
                    setCopyOriginVisible(copying);
                }
            }

            function onMouseMove(moveEvent) {
                const dx = moveEvent.clientX - startX;
                const dy = moveEvent.clientY - startY;
                if (!dragStarted) {
                    if (Math.hypot(dx, dy) < 5) return;
                    dragStarted = true;
                    isDraggingBookmark = true;
                    el._justDragged = true;
                    document.body.classList.add('is-bookmark-dragging');
                    document.body.classList.toggle('is-drag-copying', Boolean(moveEvent.ctrlKey));

                    const elRect = el.getBoundingClientRect();
                    grabOffsetX = startX - elRect.left;
                    grabOffsetY = startY - elRect.top;
                    elWidth = elRect.width / pageZoom;
                    elHeight = elRect.height / pageZoom;
                    originalParent = el.parentNode;
                    originalNextSibling = el.nextElementSibling;

                    placeholder = document.createElement('div');
                    placeholder.className = (el.classList.contains('chromeBookmarkDropdownItem')
                        ? 'chromeBookmarkDropdownItem'
                        : 'chromeBookmarkItem') + ' drag-placeholder';
                    placeholder.style.width = elWidth + 'px';
                    placeholder.style.height = elHeight + 'px';
                    originalParent.insertBefore(placeholder, el);

                    el.classList.add('is-dragged-item', 'chromeBookmarkFloatingItem');
                    el.style.position = 'fixed';
                    el.style.width = elWidth + 'px';
                    el.style.height = elHeight + 'px';
                    el.style.margin = '0';
                    el.style.zIndex = '800';
                    el.style.pointerEvents = 'none';
                    document.body.appendChild(el);

                    setCopyOriginVisible(Boolean(moveEvent.ctrlKey));
                } else {
                    document.body.classList.toggle('is-drag-copying', Boolean(moveEvent.ctrlKey));
                    setCopyOriginVisible(Boolean(moveEvent.ctrlKey));
                }

                session.update(moveEvent.clientX, moveEvent.clientY);
            }

            function onMouseUp(upEvent) {
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('mouseup', onMouseUp);
                window.removeEventListener('keydown', onCopyKeyChange);
                window.removeEventListener('keyup', onCopyKeyChange);
                const currentDropAction = session.getDropAction();
                session.cleanup();

                if (!dragStarted) return;

                const isCopy = Boolean(upEvent && upEvent.ctrlKey);
                document.body.classList.remove('is-bookmark-dragging', 'is-drag-copying');
                isDraggingBookmark = false;
                setTimeout(() => { el._justDragged = false; }, 120);

                if (currentDropAction && currentDropAction.type === 'to-side') {
                    const sideBridge = window.OneClickBookmarksBridge;
                    const targetRect = currentDropAction.rect;
                    const copied = Boolean(sideBridge && sideBridge.commitSideDrop && sideBridge.commitSideDrop(node));
                    if (isCopy) {
                        const ghost = el.cloneNode(true);
                        document.body.appendChild(ghost);
                        ghost.style.transition = 'top 0.16s ease, left 0.16s ease, transform 0.16s ease, opacity 0.16s ease';
                        ghost.style.top = (targetRect.top / pageZoom) + 'px';
                        ghost.style.left = (targetRect.left / pageZoom) + 'px';
                        ghost.style.transform = 'scale(0.35)';
                        ghost.style.opacity = '0';
                        setTimeout(() => { if (ghost.parentNode) ghost.remove(); }, 170);

                        if (placeholder && placeholder.parentNode) placeholder.remove();
                        restoreElToOrigin();
                        return;
                    }
                    setCopyOriginVisible(false, false);
                    el.style.transition = 'top 0.16s ease, left 0.16s ease, transform 0.16s ease, opacity 0.16s ease';
                    el.style.top = (targetRect.top / pageZoom) + 'px';
                    el.style.left = (targetRect.left / pageZoom) + 'px';
                    el.style.transform = 'scale(0.35)';
                    el.style.opacity = '0';
                    if (placeholder && placeholder.parentNode) placeholder.remove();
                    setTimeout(() => {
                        if (el.parentNode) el.remove();
                    }, 170);
                    if (copied) {
                        chrome.bookmarks.remove(node.id, () => {
                            if (chrome.runtime && chrome.runtime.lastError) return;
                            scheduleBookmarksReload();
                        });
                    }
                    return;
                }

                if (window.OneClickBookmarksBridge && window.OneClickBookmarksBridge.clearSideDrop) {
                    window.OneClickBookmarksBridge.clearSideDrop();
                }

                if (currentDropAction && currentDropAction.type === 'into') {
                    const targetParentId = currentDropAction.parentId;
                    if (targetParentId === node.parentId || isDescendantOrSelf(targetParentId, node)) {
                        setCopyOriginVisible(false);
                        restorePlaceholderToOrigin();
                    } else if (isCopy && node.url) {
                        const ghost = el.cloneNode(true);
                        document.body.appendChild(ghost);
                        ghost.style.transition = 'transform 0.16s ease, opacity 0.16s ease';
                        ghost.style.transform = 'scale(0.25)';
                        ghost.style.opacity = '0';
                        setTimeout(() => { if (ghost.parentNode) ghost.remove(); }, 170);

                        if (placeholder && placeholder.parentNode) placeholder.remove();
                        restoreElToOrigin();
                        chrome.bookmarks.create({
                            parentId: targetParentId,
                            title: node.title || node.url,
                            url: node.url
                        }, () => {
                            if (chrome.runtime && chrome.runtime.lastError) return;
                            scheduleBookmarksReload();
                        });
                        return;
                    } else {
                        setCopyOriginVisible(false);
                        el.style.transition = 'transform 0.16s ease, opacity 0.16s ease';
                        el.style.transform = 'scale(0.25)';
                        el.style.opacity = '0';
                        if (placeholder && placeholder.parentNode) placeholder.remove();
                        setTimeout(() => {
                            if (el.parentNode) el.remove();
                        }, 170);
                        chrome.bookmarks.move(node.id, { parentId: targetParentId }, () => {
                            if (chrome.runtime && chrome.runtime.lastError) return;
                            scheduleBookmarksReload();
                        });
                        return;
                    }
                }

                if (!currentDropAction || placeholder.style.display === 'none') {
                    setCopyOriginVisible(false, false);
                    restorePlaceholderToOrigin();
                } else if (isCopy && node.url && currentDropAction.type === 'reorder') {
                    const targetRect = placeholder.getBoundingClientRect();
                    const ghost = el.cloneNode(true);
                    document.body.appendChild(ghost);
                    ghost.style.transition = 'top 0.18s cubic-bezier(0.2, 0, 0, 1), left 0.18s cubic-bezier(0.2, 0, 0, 1), transform 0.18s cubic-bezier(0.2, 0, 0, 1)';
                    ghost.style.top = (targetRect.top / pageZoom) + 'px';
                    ghost.style.left = (targetRect.left / pageZoom) + 'px';
                    ghost.style.transform = '';
                    let ghostDone = false;
                    const finishGhost = () => {
                        if (ghostDone) return;
                        ghostDone = true;
                        if (placeholder && placeholder.parentNode) {
                            placeholder.parentNode.insertBefore(ghost, placeholder);
                            placeholder.remove();
                        } else if (ghost.parentNode) {
                            ghost.remove();
                        }
                        clearElDragStyles(ghost);
                        chrome.bookmarks.create({
                            parentId: currentDropAction.parentId,
                            index: currentDropAction.index,
                            title: node.title || node.url,
                            url: node.url
                        }, () => {
                            if (chrome.runtime && chrome.runtime.lastError) return;
                            scheduleBookmarksReload();
                        });
                    };
                    ghost.addEventListener('transitionend', finishGhost, { once: true });
                    setTimeout(finishGhost, 200);
                    restoreElToOrigin();
                    return;
                }

                setCopyOriginVisible(false, false);
                const targetRect = placeholder.getBoundingClientRect();
                el.style.transition = 'top 0.18s cubic-bezier(0.2, 0, 0, 1), left 0.18s cubic-bezier(0.2, 0, 0, 1), transform 0.18s cubic-bezier(0.2, 0, 0, 1)';
                el.style.top = (targetRect.top / pageZoom) + 'px';
                el.style.left = (targetRect.left / pageZoom) + 'px';
                el.style.transform = '';

                let cleanedUp = false;
                function finish() {
                    if (cleanedUp) return;
                    cleanedUp = true;

                    if (placeholder && placeholder.parentNode) {
                        placeholder.parentNode.insertBefore(el, placeholder);
                        placeholder.remove();
                    } else if (el.parentNode) {
                        el.remove();
                    }

                    clearElDragStyles(el);

                    if (currentDropAction && currentDropAction.type === 'reorder') {
                        const sameParent = node.parentId === currentDropAction.parentId;
                        if (!(sameParent && (currentDropAction.index === node.index || currentDropAction.index === node.index + 1))) {
                            chrome.bookmarks.move(node.id, { parentId: currentDropAction.parentId, index: currentDropAction.index }, () => {
                                if (chrome.runtime && chrome.runtime.lastError) return;
                                scheduleBookmarksReload();
                            });
                        }
                    }
                }

                el.addEventListener('transitionend', finish, { once: true });
                setTimeout(finish, 200);
            }

            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', onMouseUp);
            window.addEventListener('keydown', onCopyKeyChange);
            window.addEventListener('keyup', onCopyKeyChange);
        });
    }

    /**
     * Opens a dropdown menu for `nodes` at nesting `level`.
     * Items inside dropdowns ALWAYS display their titles (bookmark names and nested folder names),
     * even when root bar labels are hidden in General Settings.
     */
    function openDropdown(nodes, triggerEl, level, folderId = null) {
        closeContextMenu();
        closeDropdowns(level);

        const menuEl = document.createElement('div');
        menuEl.className = 'chromeBookmarkDropdown';
        menuEl.setAttribute('role', 'menu');
        menuEl.dataset.folderId = folderId || '';

        if (!nodes || nodes.length === 0) {
            const emptyEl = document.createElement('div');
            emptyEl.className = 'chromeBookmarkDropdownEmpty';
            emptyEl.textContent = '(Empty)';
            menuEl.appendChild(emptyEl);
        } else {
            nodes.forEach(node => {
                if (node.url) {
                    const link = document.createElement('a');
                    link.className = 'chromeBookmarkDropdownItem';
                    link.href = node.url;
                    link.title = node.title ? `${node.title}\n${node.url}` : node.url;
                    link.setAttribute('role', 'menuitem');
                    link._bookmarkNode = node;

                    link.appendChild(createFaviconImg(node.url));

                    const titleSpan = document.createElement('span');
                    titleSpan.className = 'chromeBookmarkDropdownTitle';
                    titleSpan.textContent = node.title || '';
                    link.appendChild(titleSpan);

                    link.addEventListener('mouseenter', () => {
                        if (!isDraggingBookmark && !document.body.classList.contains('is-dragging') && activeContextMenus.length === 0) {
                            closeDropdowns(level + 1);
                        }
                    });
                    link.addEventListener('contextmenu', (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        openNodeContextMenu(e, node, false);
                    });
                    attachBookmarkDragSupport(link, node);
                    menuEl.appendChild(link);
                } else {
                    const folderBtn = document.createElement('button');
                    folderBtn.type = 'button';
                    folderBtn.className = 'chromeBookmarkDropdownItem chromeBookmarkDropdownFolder';
                    folderBtn.title = node.title || 'Folder';
                    folderBtn.setAttribute('role', 'menuitem');
                    folderBtn.setAttribute('aria-haspopup', 'true');
                    folderBtn.setAttribute('aria-expanded', 'false');
                    folderBtn._bookmarkNode = node;

                    folderBtn.appendChild(createFolderSvg());

                    const titleSpan = document.createElement('span');
                    titleSpan.className = 'chromeBookmarkDropdownTitle';
                    titleSpan.textContent = node.title || 'Folder';
                    folderBtn.appendChild(titleSpan);

                    folderBtn.appendChild(createChevronSvg());

                    folderBtn.addEventListener('mouseenter', () => {
                        if (!isDraggingBookmark && !document.body.classList.contains('is-dragging') && activeContextMenus.length === 0) {
                            openDropdown(node.children || [], folderBtn, level + 1, node.id);
                        }
                    });
                    folderBtn.addEventListener('click', (e) => {
                        if (folderBtn._justDragged) return;
                        e.stopPropagation();
                        openDropdown(node.children || [], folderBtn, level + 1, node.id);
                    });
                    folderBtn.addEventListener('contextmenu', (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        openNodeContextMenu(e, node, false);
                    });

                    attachBookmarkDragSupport(folderBtn, node);
                    menuEl.appendChild(folderBtn);
                }
            });
        }

        document.body.appendChild(menuEl);
        triggerEl.classList.add('active');
        triggerEl.setAttribute('aria-expanded', 'true');
        openMenus.push({ menuEl, triggerEl, folderId });

        if (level === 0) {
            openRootTrigger = triggerEl;
        }

        positionDropdown(menuEl, triggerEl.getBoundingClientRect(), level > 0);
    }

    /** Creates a root-level bookmark link or folder button for the centered bar. */
    function createRootItemElement(node) {
        if (node.url) {
            const link = document.createElement('a');
            link.className = 'chromeBookmarkItem';
            link.href = node.url;
            link.title = node.title ? `${node.title}\n${node.url}` : node.url;

            link.appendChild(createFaviconImg(node.url));

            const titleSpan = document.createElement('span');
            titleSpan.className = 'chromeBookmarkTitle';
            titleSpan.textContent = node.title || '';
            link.appendChild(titleSpan);
            link._bookmarkNode = node;
            link.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                closeDropdowns(0);
                openNodeContextMenu(e, node, true);
            });
            attachBookmarkDragSupport(link, node);
            return link;
        }

        const folderBtn = document.createElement('button');
        folderBtn.type = 'button';
        folderBtn.className = 'chromeBookmarkItem chromeBookmarkFolderBtn';
        folderBtn.title = node.title || 'Folder';
        folderBtn.setAttribute('aria-haspopup', 'true');
        folderBtn.setAttribute('aria-expanded', 'false');
        folderBtn._bookmarkNode = node;

        const titleSpan = document.createElement('span');
        titleSpan.className = 'chromeBookmarkTitle';
        titleSpan.textContent = node.title || 'Folder';
        folderBtn.appendChild(titleSpan);

        folderBtn.addEventListener('click', (e) => {
            if (folderBtn._justDragged) return;
            e.stopPropagation();
            if (openRootTrigger === folderBtn) {
                closeDropdowns(0);
            } else {
                openDropdown(node.children || [], folderBtn, 0, node.id);
            }
        });
        folderBtn.addEventListener('mouseenter', () => {
            if (openRootTrigger && openRootTrigger !== folderBtn && !isDraggingBookmark && activeContextMenus.length === 0) {
                openDropdown(node.children || [], folderBtn, 0, node.id);
            }
        });
        folderBtn.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeDropdowns(0);
            openNodeContextMenu(e, node, true);
        });

        attachBookmarkDragSupport(folderBtn, node);
        return folderBtn;
    }

    /** Measures available width and moves any overflowing root items into the "»" overflow menu. */
    function updateOverflowLayout() {
        closeContextMenu();
        closeDropdowns(0);
        const items = [...trackEl.children];
        overflowNodes = [];

        items.forEach(el => el.classList.remove('chromeBookmarkOverflowed'));
        overflowBtn.classList.add('hidden');

        if (!isSettingEnabled('showChromeBookmarksBar', true) || items.length === 0) {
            updateHeaderOverlapClasses();
            return;
        }

        const pageZoom = getPageZoom();
        const barScale = parseFloat(document.documentElement.style.getPropertyValue('--bookmarks-bar-scale')) || 1;
        const barStyle = window.getComputedStyle(barEl);
        const padLeft = (parseFloat(barStyle.paddingLeft) || 0) * barScale;
        const padRight = (parseFloat(barStyle.paddingRight) || 0) * barScale;
        const borderLeft = (parseFloat(barStyle.borderLeftWidth) || 0) * barScale;
        const borderRight = (parseFloat(barStyle.borderRightWidth) || 0) * barScale;
        const isBarShape = document.documentElement.classList.contains('bookmarks-bar-shape-bar');
        const computedMaxW = (!isBarShape && barStyle.maxWidth && barStyle.maxWidth.endsWith('px'))
            ? parseFloat(barStyle.maxWidth) * barScale
            : Infinity;
        const maxBarWidth = Math.min((window.innerWidth / pageZoom) - (isBarShape ? 0 : 24), computedMaxW);
        const totalAvailable = maxBarWidth - padLeft - padRight - borderLeft - borderRight;
        if (totalAvailable <= 0) {
            updateHeaderOverlapClasses();
            return;
        }

        // First check if all items fit without the overflow button
        const gap = 4 * barScale;
        let usedWidth = 0;
        let overflowStartIndex = -1;

        for (let i = 0; i < items.length; i++) {
            const itemWidth = items[i].getBoundingClientRect().width / pageZoom;
            const nextWidth = usedWidth + (i > 0 ? gap : 0) + itemWidth;
            if (nextWidth > totalAvailable) {
                overflowStartIndex = i;
                break;
            }
            usedWidth = nextWidth;
        }

        if (overflowStartIndex === -1) {
            updateHeaderOverlapClasses();
            return;
        }

        // Reserve space for the "»" overflow button + its flex gap and recompute how many fit
        overflowBtn.classList.remove('hidden');
        const measuredOverflowWidth = overflowBtn.getBoundingClientRect().width / pageZoom;
        overflowBtn.classList.add('hidden');
        const overflowBtnWidth = Math.max(32 * barScale, measuredOverflowWidth || 0);
        const availableWithOverflow = Math.max(0, totalAvailable - overflowBtnWidth - gap - 2);
        usedWidth = 0;
        overflowStartIndex = items.length;

        for (let i = 0; i < items.length; i++) {
            const itemWidth = items[i].getBoundingClientRect().width / pageZoom;
            const nextWidth = usedWidth + (i > 0 ? gap : 0) + itemWidth;
            if (nextWidth > availableWithOverflow) {
                overflowStartIndex = i;
                break;
            }
            usedWidth = nextWidth;
        }

        for (let i = overflowStartIndex; i < items.length; i++) {
            items[i].classList.add('chromeBookmarkOverflowed');
            overflowNodes.push(bookmarksBarNodes[i]);
        }

        if (overflowNodes.length > 0) {
            overflowBtn.classList.remove('hidden');
        }
        updateHeaderOverlapClasses();
    }

    /** Toggles corner-overlap classes so corner icons stay at top unless a pill/notch reaches them. */
    function updateHeaderOverlapClasses() {
        const root = document.documentElement;
        if (root.classList.contains('no-chrome-bookmarks-bar') || root.classList.contains('bookmarks-bar-shape-bar')) {
            root.classList.remove('bookmarks-bar-overlaps-left', 'bookmarks-bar-overlaps-right');
            return;
        }
        const barRect = barEl.getBoundingClientRect();
        const headingEl = document.getElementById('headingContainer');
        const settingsEl = document.getElementById('settingsPageButton');
        const binEl = document.getElementById('deleteBinButton');

        let overlapsLeft = false;
        if (headingEl && window.getComputedStyle(headingEl).display !== 'none') {
            const hr = headingEl.getBoundingClientRect();
            if (hr.width > 0 && barRect.left < hr.right + 12) {
                overlapsLeft = true;
            }
        }
        if (!overlapsLeft && binEl && window.getComputedStyle(binEl).display !== 'none') {
            const br = binEl.getBoundingClientRect();
            if (br.width > 0 && barRect.left < br.right + 12) {
                overlapsLeft = true;
            }
        }

        let overlapsRight = false;
        if (settingsEl && window.getComputedStyle(settingsEl).display !== 'none') {
            const rr = settingsEl.getBoundingClientRect();
            if (rr.width > 0 && barRect.right > rr.left - 12) {
                overlapsRight = true;
            }
        }

        root.classList.toggle('bookmarks-bar-overlaps-left', overlapsLeft);
        root.classList.toggle('bookmarks-bar-overlaps-right', overlapsRight);
    }

    /** Renders the root bookmarks bar and updates overflow layout. */
    function renderBookmarksBar() {
        closeContextMenu();
        closeDropdowns(0);
        trackEl.innerHTML = '';

        bookmarksBarNodes.forEach(node => {
            trackEl.appendChild(createRootItemElement(node));
        });

        syncBarSettingsClasses();
        requestAnimationFrame(updateOverflowLayout);
    }

    /** Extracts the Bookmarks Bar children from Chrome's bookmark tree. */
    function findBookmarksBarNode(tree) {
        if (!Array.isArray(tree) || tree.length === 0) return null;
        const rootChildren = tree[0].children || [];
        return (
            rootChildren.find(n => n.folderType === 'bookmarks-bar') ||
            rootChildren.find(n => n.id === '1') ||
            rootChildren.find(n => /^bookmarks?\s*bar$/i.test((n.title || '').trim())) ||
            rootChildren[0] ||
            null
        );
    }

    /** Loads Chrome's Bookmarks Bar via chrome.bookmarks.getTree() and renders it. */
    function loadChromeBookmarksBar() {
        if (typeof chrome === 'undefined' || !chrome.bookmarks || !chrome.bookmarks.getTree) {
            bookmarksBarNodes = [];
            syncBarSettingsClasses();
            return;
        }

        chrome.bookmarks.getTree((tree) => {
            if (chrome.runtime && chrome.runtime.lastError) {
                bookmarksBarNodes = [];
                syncBarSettingsClasses();
                return;
            }
            const barNode = findBookmarksBarNode(tree);
            bookmarksBarId = (barNode && barNode.id) ? barNode.id : '1';
            bookmarksBarNodes = (barNode && Array.isArray(barNode.children)) ? barNode.children : [];
            renderBookmarksBar();
        });
    }

    /** Debounced reload for live bookmark sync events. */
    function scheduleBookmarksReload() {
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(loadChromeBookmarksBar, 60);
    }

    overflowBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (openRootTrigger === overflowBtn) {
            closeDropdowns(0);
        } else {
            openDropdown(overflowNodes, overflowBtn, 0, bookmarksBarId);
        }
    });
    overflowBtn.addEventListener('mouseenter', () => {
        if (openRootTrigger && openRootTrigger !== overflowBtn && !isDraggingBookmark && activeContextMenus.length === 0) {
            openDropdown(overflowNodes, overflowBtn, 0, bookmarksBarId);
        }
    });

    // Prevent accidental navigation/toggle right after finishing a drag
    document.addEventListener('click', (e) => {
        const item = e.target.closest('.chromeBookmarkItem, .chromeBookmarkDropdownItem');
        if (item && item._justDragged) {
            e.preventDefault();
            e.stopPropagation();
        }
    }, true);

    window.addEventListener('dragstart', (e) => {
        if (isDraggingBookmark || (e.target && e.target.closest('#chromeBookmarksBar, .chromeBookmarkDropdown'))) {
            e.preventDefault();
        }
    });

    barEl.addEventListener('contextmenu', (e) => {
        if (e.target.closest('.chromeBookmarkItem, #chromeBookmarksOverflowBtn')) return;
        e.preventDefault();
        e.stopPropagation();
        closeDropdowns(0);
        openEmptyBarContextMenu(e);
    });

    document.addEventListener('mousedown', (e) => {
        if (activeContextMenus.length > 0 && !isInsideContextMenus(e.target)) {
            closeContextMenu();
        }
    }, true);

    document.addEventListener('click', (e) => {
        if (activeContextMenus.length > 0 && !isInsideContextMenus(e.target)) {
            closeContextMenu();
        }
        if (openMenus.length === 0) return;
        const clickedInsideMenu = openMenus.some(entry => entry.menuEl.contains(e.target));
        const clickedTrigger = openRootTrigger && openRootTrigger.contains(e.target);
        if (!clickedInsideMenu && !clickedTrigger) {
            closeDropdowns(0);
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (activeContextMenus.length > 0) {
                closeContextMenu();
                return;
            }
            if (openMenus.length > 0) {
                closeDropdowns(0);
                return;
            }
        }
        // Alt+B toggles the centered bookmarks bar on the New Tab page
        if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'b') {
            e.preventDefault();
            const nextState = isSettingEnabled('showChromeBookmarksBar', true) ? 'off' : 'on';
            localStorage.setItem('showChromeBookmarksBar', JSON.stringify(nextState));
            syncBarSettingsClasses();
            requestAnimationFrame(updateOverflowLayout);
        }
    });

    window.addEventListener('chromeBookmarksBarSettingUpdated', () => {
        syncBarSettingsClasses();
        requestAnimationFrame(updateOverflowLayout);
    });

    window.addEventListener('resize', () => {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = requestAnimationFrame(updateOverflowLayout);
    });

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
            requestAnimationFrame(updateOverflowLayout);
        });
    }

    window.addEventListener('storage', (e) => {
        if (e.key === 'showChromeBookmarksBar' || e.key === 'centerChromeBookmarksBar' || e.key === 'hideChromeBookmarksBarText' || e.key === 'showChromeBookmarksBarText' || e.key === 'chromeBookmarksBarBorder' || e.key === 'chromeBookmarksBarShape' || e.key === 'chromeBookmarksBarTheme' || e.key === 'chromeBookmarksBarMaterial' || e.key === 'chromeBookmarksBarScale' || e.key === 'selectedBackground' || e.key === 'dailyBackground' || e.key === 'customBackgroundUrl') {
            syncBarSettingsClasses();
            requestAnimationFrame(updateOverflowLayout);
        }
    });

    // Re-evaluate adaptive glass text color whenever #backgroundImage updates or browser color scheme changes
    const bgImageObserverTarget = document.getElementById('backgroundImage');
    if (bgImageObserverTarget && typeof MutationObserver !== 'undefined') {
        const bgObserver = new MutationObserver(() => {
            syncBarSettingsClasses();
        });
        bgObserver.observe(bgImageObserverTarget, { attributes: true, attributeFilter: ['style'] });
    }
    if (window.matchMedia) {
        const lightMediaQuery = window.matchMedia('(prefers-color-scheme: light)');
        if (lightMediaQuery.addEventListener) {
            lightMediaQuery.addEventListener('change', () => syncBarSettingsClasses());
        }
    }

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            syncBarSettingsClasses();
            requestAnimationFrame(updateOverflowLayout);
        }
    });

    // Live sync whenever Chrome bookmarks are added, removed, edited, or moved
    if (typeof chrome !== 'undefined' && chrome.bookmarks) {
        const events = ['onCreated', 'onRemoved', 'onChanged', 'onMoved', 'onChildrenReordered', 'onImportEnded'];
        events.forEach(eventName => {
            if (chrome.bookmarks[eventName] && chrome.bookmarks[eventName].addListener) {
                chrome.bookmarks[eventName].addListener(scheduleBookmarksReload);
            }
        });
    }

    // Bridge for dragging Home Page side bookmarks onto the Chrome Bookmarks Bar (shares createBarDragSession)
    let externalBarPlaceholder = null;
    let externalBarFloatingEl = null;
    let externalDragSession = null;
    let externalDragSize = { elWidth: 90, elHeight: 26 };

    function clearBarDrop() {
        isDraggingBookmark = false;
        if (externalDragSession) {
            externalDragSession.cleanup();
            externalDragSession = null;
        }
        if (openMenus.length > 0) {
            closeDropdowns(0);
        }
        if (externalBarPlaceholder && externalBarPlaceholder.parentNode) {
            externalBarPlaceholder.remove();
        }
        externalBarPlaceholder = null;
        if (externalBarFloatingEl && externalBarFloatingEl.parentNode) {
            externalBarFloatingEl.remove();
        }
        externalBarFloatingEl = null;
    }

    function previewBarDrop(mx, my, title, url) {
        if (!isSettingEnabled('showChromeBookmarksBar', true) ||
            document.documentElement.classList.contains('no-chrome-bookmarks-bar')) {
            clearBarDrop();
            return null;
        }

        const pageZoom = getPageZoom();
        if (!externalBarFloatingEl) {
            const barRect = barEl.getBoundingClientRect();
            const inBarZone = mx >= barRect.left - 16 && mx <= barRect.right + 16 && my <= barRect.bottom + 18;
            if (!inBarZone && openMenus.length === 0) {
                return null;
            }
            externalBarFloatingEl = document.createElement('a');
            externalBarFloatingEl.className = 'chromeBookmarkItem is-dragged-item chromeBookmarkFloatingItem';
            externalBarFloatingEl.href = url || '#';
            if (url) externalBarFloatingEl.appendChild(createFaviconImg(url));
            const titleSpan = document.createElement('span');
            titleSpan.className = 'chromeBookmarkTitle';
            titleSpan.textContent = title || url || '';
            externalBarFloatingEl.appendChild(titleSpan);
            externalBarFloatingEl.style.position = 'fixed';
            externalBarFloatingEl.style.margin = '0';
            externalBarFloatingEl.style.zIndex = '800';
            externalBarFloatingEl.style.pointerEvents = 'none';
            document.body.appendChild(externalBarFloatingEl);

            const floatRect = externalBarFloatingEl.getBoundingClientRect();
            externalDragSize = {
                elWidth: (floatRect.width / pageZoom) || 90,
                elHeight: (floatRect.height / pageZoom) || 26
            };
        }

        isDraggingBookmark = true;

        if (!externalDragSession) {
            externalDragSession = createBarDragSession({
                getEl: () => externalBarFloatingEl,
                getNode: () => null,
                getPlaceholder: () => externalBarPlaceholder,
                ensurePlaceholder: (isHorizontal, elWidth, elHeight) => {
                    if (!externalBarPlaceholder) {
                        externalBarPlaceholder = document.createElement('div');
                    }
                    externalBarPlaceholder.className = (isHorizontal ? 'chromeBookmarkItem' : 'chromeBookmarkDropdownItem') + ' drag-placeholder';
                    externalBarPlaceholder.style.width = isHorizontal ? (elWidth + 'px') : '';
                    externalBarPlaceholder.style.height = elHeight + 'px';
                    return externalBarPlaceholder;
                },
                getSize: () => externalDragSize,
                getGrabOffset: (elWidth, elHeight) => ({
                    grabOffsetX: (elWidth * pageZoom) / 2,
                    grabOffsetY: (elHeight * pageZoom) / 2
                }),
                isExternal: true,
                isActive: () => !!externalDragSession
            });
        }

        const result = externalDragSession.update(mx, my);
        if (!result) {
            clearBarDrop();
            return null;
        }
        return result;
    }

    function commitBarDrop(title, url, dropAction) {
        clearBarDrop();
        if (!dropAction || typeof chrome === 'undefined' || !chrome.bookmarks || !chrome.bookmarks.create) return;
        const payload = {
            parentId: dropAction.parentId || bookmarksBarId,
            title: title || url,
            url: url
        };
        if (dropAction.type === 'reorder' && typeof dropAction.index === 'number') {
            payload.index = dropAction.index;
        }
        chrome.bookmarks.create(payload, () => {
            if (chrome.runtime && chrome.runtime.lastError) return;
            scheduleBookmarksReload();
        });
    }

    window.OneClickBookmarksBridge = Object.assign(window.OneClickBookmarksBridge || {}, {
        previewBarDrop,
        clearBarDrop,
        commitBarDrop,
        openContextMenu,
        closeContextMenu,
        showBookmarkPromptDialog,
        copyTextToClipboard
    });

    loadChromeBookmarksBar();
})();
