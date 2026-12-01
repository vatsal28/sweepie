# Sweepie Windows Desktop Icon Position Restorer
# Uses official documented Shell COM API (IShellWindows + IFolderView::SelectAndPositionItems).
# Usage:
#   Batch:  powershell.exe -STA -NoProfile -NonInteractive -ExecutionPolicy Bypass -File setDesktopIcons.ps1 -InputPath <jsonFile>
#   Stream: powershell.exe -STA -NoProfile -NonInteractive -ExecutionPolicy Bypass -File setDesktopIcons.ps1 -Stream

param(
    [string]$InputPath = '',
    [switch]$Stream
)

$ErrorActionPreference = 'SilentlyContinue'

$csharp = @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public class SweepieIconTarget {
    public string filePath;
    public int rawX;
    public int rawY;
}

public class SweepiePositionResult {
    public int positioned;
    public int missing;
    public bool autoArrange;
}

public static class SweepieDesktopPositioner {
    [StructLayout(LayoutKind.Sequential)]
    public struct POINT {
        public int X;
        public int Y;
    }

    [DllImport("shlwapi.dll", CharSet = CharSet.Unicode)]
    static extern int StrRetToBSTR(IntPtr pstr, IntPtr pidl, out IntPtr pbstr);

    [DllImport("ole32.dll")]
    static extern void CoTaskMemFree(IntPtr pv);

    [DllImport("user32.dll")]
    static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();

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
        [PreserveSig]
        int GetDefaultSpacing(out POINT ppt);
        [PreserveSig]
        int GetAutoArrange();
        [PreserveSig]
        int SelectItem(int iItem, uint dwFlags);
        [PreserveSig]
        int SelectAndPositionItems(
            uint cidl,
            [MarshalAs(UnmanagedType.LPArray, SizeParamIndex = 0)] IntPtr[] apidl,
            [MarshalAs(UnmanagedType.LPArray, SizeParamIndex = 0)] POINT[] apt,
            uint dwFlags
        );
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

    public static SweepiePositionResult RestorePositions(SweepieIconTarget[] targets) {
        var res = new SweepiePositionResult { positioned = 0, missing = targets != null ? targets.Length : 0, autoArrange = false };
        if (targets == null || targets.Length == 0) return res;

        var wanted = new Dictionary<string, POINT>(StringComparer.OrdinalIgnoreCase);
        foreach (var t in targets) {
            if (!string.IsNullOrEmpty(t.filePath)) {
                wanted[t.filePath] = new POINT { X = t.rawX, Y = t.rawY };
            }
        }
        if (wanted.Count == 0) return res;

        var pidlsToFree = new List<IntPtr>();
        IntPtr strBuf = IntPtr.Zero;
        try {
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
            object dispatch = shellWindows.FindWindowSW(ref loc, ref empty, 0x08, out hwnd, 0x01);
            if (dispatch == null) return res;

            var sp = (IServiceProvider)dispatch;
            Guid sidTopLevelBrowser = new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837");
            Guid iidShellBrowser = typeof(IShellBrowser).GUID;
            object browserObj;
            if (sp.QueryService(ref sidTopLevelBrowser, ref iidShellBrowser, out browserObj) != 0 || browserObj == null) {
                return res;
            }

            var browser = (IShellBrowser)browserObj;
            object viewObj;
            browser.QueryActiveShellView(out viewObj);
            if (viewObj == null) return res;

            var folderView = (IFolderView)viewObj;
            if (folderView.GetAutoArrange() == 0) {
                res.autoArrange = true;
                return res;
            }

            Guid iidShellFolder = typeof(IShellFolder).GUID;
            object folderObj;
            folderView.GetFolder(ref iidShellFolder, out folderObj);
            var shellFolder = (IShellFolder)folderObj;

            int count;
            folderView.ItemCount(0x00000002, out count);

            var matchedPidls = new List<IntPtr>();
            var matchedPts = new List<POINT>();
            strBuf = Marshal.AllocHGlobal(528);

            for (int i = 0; i < count; i++) {
                IntPtr pidl = IntPtr.Zero;
                folderView.Item(i, out pidl);
                if (pidl == IntPtr.Zero) continue;

                bool keep = false;
                try {
                    if (shellFolder.GetDisplayNameOf(pidl, 0x8000, strBuf) == 0) {
                        IntPtr bstr;
                        if (StrRetToBSTR(strBuf, pidl, out bstr) == 0 && bstr != IntPtr.Zero) {
                            string fullPath = Marshal.PtrToStringBSTR(bstr);
                            Marshal.FreeBSTR(bstr);
                            POINT targetPt;
                            if (!string.IsNullOrEmpty(fullPath) && wanted.TryGetValue(fullPath, out targetPt)) {
                                matchedPidls.Add(pidl);
                                matchedPts.Add(targetPt);
                                pidlsToFree.Add(pidl);
                                wanted.Remove(fullPath);
                                keep = true;
                            }
                        }
                    }
                } finally {
                    if (!keep && pidl != IntPtr.Zero) CoTaskMemFree(pidl);
                }
            }

            if (matchedPidls.Count > 0) {
                const uint SVSI_POSITIONITEM = 0x00000000;
                int hr = folderView.SelectAndPositionItems(
                    (uint)matchedPidls.Count,
                    matchedPidls.ToArray(),
                    matchedPts.ToArray(),
                    SVSI_POSITIONITEM
                );
                if (hr == 0) {
                    res.positioned = matchedPidls.Count;
                }
            }
            res.missing = wanted.Count;
        } catch {
            // Non-fatal cosmetic restore
        } finally {
            if (strBuf != IntPtr.Zero) Marshal.FreeHGlobal(strBuf);
            foreach (var p in pidlsToFree) {
                if (p != IntPtr.Zero) CoTaskMemFree(p);
            }
        }
        return res;
    }
}
"@

function Invoke-RestoreFromJson([string]$rawJson) {
    if ([string]::IsNullOrWhiteSpace($rawJson)) {
        return '{"positioned":0,"missing":0,"autoArrange":false}'
    }
    $parsed = $rawJson | ConvertFrom-Json
    if ($null -eq $parsed) {
        return '{"positioned":0,"missing":0,"autoArrange":false}'
    }
    $list = New-Object System.Collections.Generic.List[SweepieIconTarget]
    foreach ($entry in @($parsed)) {
        if ($null -ne $entry.filePath) {
            $t = New-Object SweepieIconTarget
            $t.filePath = [string]$entry.filePath
            $t.rawX = [int]$entry.rawX
            $t.rawY = [int]$entry.rawY
            $list.Add($t)
        }
    }
    $result = [SweepieDesktopPositioner]::RestorePositions($list.ToArray())
    return ($result | ConvertTo-Json -Compress)
}

try {
    Add-Type -TypeDefinition $csharp -Language CSharp -ErrorAction Stop | Out-Null

    if ($Stream) {
        [Console]::Out.WriteLine("READY")
        [Console]::Out.Flush()
        while ($true) {
            $line = [Console]::In.ReadLine()
            if ($null -eq $line -or $line.Trim() -eq "EXIT") { break }
            try {
                $outJson = Invoke-RestoreFromJson $line
                [Console]::Out.WriteLine($outJson)
            } catch {
                [Console]::Out.WriteLine('{"positioned":0,"missing":0,"autoArrange":false}')
            }
            [Console]::Out.Flush()
        }
        exit 0
    }

    if ([string]::IsNullOrWhiteSpace($InputPath) -or -not (Test-Path -LiteralPath $InputPath)) {
        Write-Output '{"positioned":0,"missing":0,"autoArrange":false}'
        exit 0
    }
    $raw = Get-Content -LiteralPath $InputPath -Raw -Encoding UTF8
    Write-Output (Invoke-RestoreFromJson $raw)
} catch {
    Write-Output '{"positioned":0,"missing":0,"autoArrange":false}'
}
