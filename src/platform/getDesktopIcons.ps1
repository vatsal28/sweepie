# Sweepie Windows Desktop Icon Coordinate Bridge
# Uses official documented Shell COM APIs (IShellWindows + IFolderView) — zero process injection.
# Outputs JSON array: [{ "filePath": "...", "fileName": "...", "x": 0, "y": 0 }]

$ErrorActionPreference = 'SilentlyContinue'

$csharp = @"
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

public class SweepieIconRecord {
    public string filePath;
    public string fileName;
    public int x;
    public int y;
    public int rawX;
    public int rawY;
    public int spacingX;
    public int spacingY;
}

public static class SweepieDesktopCom {
    [StructLayout(LayoutKind.Sequential)]
    public struct POINT {
        public int X;
        public int Y;
    }

    [DllImport("shlwapi.dll", CharSet = CharSet.Unicode)]
    static extern int StrRetToBSTR(IntPtr pstr, IntPtr pidl, out IntPtr pbstr);

    [DllImport("user32.dll")]
    static extern bool ClientToScreen(IntPtr hWnd, ref POINT lpPoint);

    [DllImport("user32.dll")]
    static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr FindWindowEx(IntPtr hwndParent, IntPtr hwndChildAfter, string lpszClass, string lpszWindow);

    [DllImport("ole32.dll")]
    static extern void CoTaskMemFree(IntPtr pv);

    [ComImport, Guid("85CB6900-4D95-11CF-960C-0080C7F4EE85"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    interface IShellWindows {
        int Count { get; }
        [return: MarshalAs(UnmanagedType.IDispatch)]
        object Item(object index);
        [return: MarshalAs(UnmanagedType.IUnknown)]
        object _NewEnum();
        void Register([MarshalAs(UnmanagedType.IDispatch)] object pid, int hwnd, int swClass, out int plCookie);
        void RegisterPending(int lThreadId, ref object pvarloc, ref object pvarlocRoot, int swClass, out int plCookie);
        void Revoke(int lCookie);
        void OnNavigate(int lCookie, ref object pvarloc);
        void OnActivated(int lCookie, bool fActive);
        [return: MarshalAs(UnmanagedType.IDispatch)]
        object FindWindowSW(ref object pvarloc, ref object pvarlocRoot, int swClass, out int pHWND, int swfwOptions);
    }

    [ComImport, Guid("6D5140C1-7436-11CE-8034-00AA006009FA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IServiceProvider {
        [PreserveSig]
        int QueryService(ref Guid guidService, ref Guid riid, [MarshalAs(UnmanagedType.IUnknown)] out object ppvObject);
    }

    [ComImport, Guid("000214E2-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellBrowser {
        void GetWindow(out IntPtr phwnd);
        void ContextSensitiveHelp(bool fEnterMode);
        void InsertMenusSB(IntPtr hmenuShared, IntPtr lpMenuWidths);
        void SetMenuSB(IntPtr hmenuShared, IntPtr holemenuRes, IntPtr hwndActiveObject);
        void RemoveMenusSB(IntPtr hmenuShared);
        void SetStatusTextSB([MarshalAs(UnmanagedType.LPWStr)] string pszStatusText);
        void EnableModelessSB(bool fEnable);
        void TranslateAcceleratorSB(IntPtr lpmsg, ushort wID);
        void BrowseObject(IntPtr pidl, uint wFlags);
        void GetViewStateStream(uint grfMode, out IntPtr ppStrm);
        void GetControlWindow(uint id, out IntPtr lphwnd);
        void SendControlMsg(uint id, uint uMsg, IntPtr wParam, IntPtr lParam, out IntPtr pret);
        void QueryActiveShellView([MarshalAs(UnmanagedType.IUnknown)] out object ppshv);
    }

    [ComImport, Guid("000214E3-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellView {
        void GetWindow(out IntPtr phwnd);
    }

    [ComImport, Guid("CDE725B0-CCC9-4519-917E-325D72FAB4CE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IFolderView {
        void GetCurrentViewMode(out uint pViewMode);
        void SetCurrentViewMode(uint ViewMode);
        void GetFolder(ref Guid riid, [MarshalAs(UnmanagedType.IUnknown)] out object ppv);
        void Item(int iItemIndex, out IntPtr ppidl);
        void ItemCount(uint uFlags, out int pcItems);
        void Items(uint uFlags, ref Guid riid, [MarshalAs(UnmanagedType.IUnknown)] out object ppv);
        void GetSelectionMarkedItem(out int piItem);
        void GetFocusedItem(out int piItem);
        [PreserveSig]
        int GetItemPosition(IntPtr pidl, out POINT ppt);
        [PreserveSig]
        int GetSpacing(ref POINT ppt);
    }

    [ComImport, Guid("000214E6-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellFolder {
        void ParseDisplayName(IntPtr hwnd, IntPtr pbc, [MarshalAs(UnmanagedType.LPWStr)] string pszDisplayName, ref uint pchEaten, out IntPtr ppidl, ref uint pdwAttributes);
        void EnumObjects(IntPtr hwnd, uint grfFlags, out IntPtr ppenumIDList);
        void BindToObject(IntPtr pidl, IntPtr pbc, ref Guid riid, out IntPtr ppv);
        void BindToStorage(IntPtr pidl, IntPtr pbc, ref Guid riid, out IntPtr ppv);
        [PreserveSig]
        int CompareIDs(IntPtr lParam, IntPtr pidl1, IntPtr pidl2);
        void CreateViewObject(IntPtr hwndOwner, ref Guid riid, out IntPtr ppv);
        void GetAttributesOf(uint cidl, IntPtr apidl, ref uint rgfInOut);
        void GetUIObjectOf(IntPtr hwndOwner, uint cidl, IntPtr apidl, ref Guid riid, IntPtr rgfReserved, out IntPtr ppv);
        [PreserveSig]
        int GetDisplayNameOf(IntPtr pidl, uint uFlags, IntPtr pName);
    }

    public static List<SweepieIconRecord> GetIcons() {
        var results = new List<SweepieIconRecord>();
        try {
            // Ensure Per-Monitor DPI Awareness v2 so ClientToScreen & GetItemPosition match true physical pixels
            try {
                if (!SetProcessDpiAwarenessContext((IntPtr)(-4))) {
                    SetProcessDPIAware();
                }
            } catch {
                try { SetProcessDPIAware(); } catch { }
            }

            Type shellWindowsType = Type.GetTypeFromCLSID(new Guid("9BA05972-F6A8-11CF-A442-00A0C90A8F39"));
            var shellWindows = (IShellWindows)Activator.CreateInstance(shellWindowsType);

            object loc = 0; // CSIDL_DESKTOP
            object empty = Type.Missing;
            int hwnd;
            const int SWC_DESKTOP = 0x08;
            const int SWFO_NEEDDISPATCH = 0x01;
            object dispatch = shellWindows.FindWindowSW(ref loc, ref empty, SWC_DESKTOP, out hwnd, SWFO_NEEDDISPATCH);
            if (dispatch == null) return results;

            var sp = (IServiceProvider)dispatch;
            Guid sidTopLevelBrowser = new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837");
            Guid iidShellBrowser = typeof(IShellBrowser).GUID;
            object browserObj;
            if (sp.QueryService(ref sidTopLevelBrowser, ref iidShellBrowser, out browserObj) != 0 || browserObj == null) {
                return results;
            }

            var browser = (IShellBrowser)browserObj;
            object viewObj;
            browser.QueryActiveShellView(out viewObj);
            if (viewObj == null) return results;

            var shellView = (IShellView)viewObj;
            IntPtr viewHwnd;
            shellView.GetWindow(out viewHwnd);
            IntPtr listViewHwnd = FindWindowEx(viewHwnd, IntPtr.Zero, "SysListView32", null);
            if (listViewHwnd == IntPtr.Zero) listViewHwnd = viewHwnd;

            var folderView = (IFolderView)viewObj;
            Guid iidShellFolder = typeof(IShellFolder).GUID;
            object folderObj;
            folderView.GetFolder(ref iidShellFolder, out folderObj);
            var shellFolder = (IShellFolder)folderObj;

            int count;
            const uint SVGIO_ALLVIEW = 0x00000002;
            const uint SHGDN_FORPARSING = 0x8000;
            folderView.ItemCount(SVGIO_ALLVIEW, out count);

            POINT spacingPt = new POINT();
            folderView.GetSpacing(ref spacingPt);

            IntPtr strBuf = Marshal.AllocHGlobal(528);
            try {
                for (int i = 0; i < count; i++) {
                    IntPtr pidl = IntPtr.Zero;
                    try {
                        folderView.Item(i, out pidl);
                        if (pidl == IntPtr.Zero) continue;

                        POINT rawPt;
                        if (folderView.GetItemPosition(pidl, out rawPt) != 0) continue;
                        POINT screenPt = rawPt;
                        if (!ClientToScreen(listViewHwnd, ref screenPt)) {
                            screenPt = rawPt;
                        }

                        if (shellFolder.GetDisplayNameOf(pidl, SHGDN_FORPARSING, strBuf) != 0) continue;
                        IntPtr bstr;
                        if (StrRetToBSTR(strBuf, pidl, out bstr) != 0 || bstr == IntPtr.Zero) continue;
                        string fullPath = Marshal.PtrToStringBSTR(bstr);
                        Marshal.FreeBSTR(bstr);

                        if (string.IsNullOrEmpty(fullPath)) continue;
                        results.Add(new SweepieIconRecord {
                            filePath = fullPath,
                            fileName = Path.GetFileName(fullPath),
                            x = screenPt.X,
                            y = screenPt.Y,
                            rawX = rawPt.X,
                            rawY = rawPt.Y,
                            spacingX = spacingPt.X,
                            spacingY = spacingPt.Y
                        });
                    } finally {
                        if (pidl != IntPtr.Zero) CoTaskMemFree(pidl);
                    }
                }
            } finally {
                Marshal.FreeHGlobal(strBuf);
            }
        } catch {
            // Gracefully return empty list when desktop shell view is unavailable
        }
        return results;
    }
}
"@

try {
    Add-Type -TypeDefinition $csharp -Language CSharp -ErrorAction Stop | Out-Null
    $icons = [SweepieDesktopCom]::GetIcons()
    if ($null -eq $icons -or $icons.Count -eq 0) {
        Write-Output "[]"
    } else {
        $json = $icons | ConvertTo-Json -Compress
        # This pipe uses the PC's legacy code page, so escape anything it could garble
        $json = [regex]::Replace($json, '[^\x00-\x7F]', { param($m) '\u{0:x4}' -f [int][char]$m.Value })
        if ($icons.Count -eq 1) {
            Write-Output "[$json]"
        } else {
            Write-Output $json
        }
    }
} catch {
    Write-Output "[]"
}
