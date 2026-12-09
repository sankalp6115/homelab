class TermuxDevice:
    def __init__():
        #initialise ip,password for a device, name, unique id, brand, specs, like ram, storage, cpu etc
        return ""

    def battery():
        data = subprocess.run(
            ["termux-battery-status"],
            capture_output=True,
            text=True
        )
        return json.loads(data.stdout)

    def storage():
        data = subprocess.run(
            ["df","-h","/data"],
            capture_output=True,
            text=True
        )

        lines = data.stdout.strip().splitlines()
        if len(lines) > 1:
            parts = lines[1].split()
            # parts = [Filesystem, Size, Used, Avail, Use%, Mounted_on]
            size = parts[1]
            used_space = parts[2]
            available_space = parts[3]
            percent_used = parts[4]

        return {
            "Total Space": size,
            "Used Space": used_space,
            "Available": available_space,
            "Used": percent_used
        }