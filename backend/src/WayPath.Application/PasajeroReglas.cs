namespace WayPath.Application;

// Reglas de edad de pasajeros. Se usan al registrar pasajeros y al reservar.
public static class PasajeroReglas
{
    public const int EdadMaxima = 120;
    public const int EdadMaximaInfante = 2;   // menor de 2 años
    public const int EdadMaximaNino = 12;     // de 2 a 11 años
    public const int EdadMinimaAdultoMayor = 65;

    public static int EdadEn(DateOnly nacimiento, DateOnly referencia)
    {
        var edad = referencia.Year - nacimiento.Year;
        if (nacimiento > referencia.AddYears(-edad)) edad--;
        return edad;
    }

    public static string CategoriaPara(DateOnly nacimiento, DateOnly referencia)
    {
        var edad = EdadEn(nacimiento, referencia);
        if (edad < EdadMaximaInfante) return "INFANTE";
        if (edad < EdadMaximaNino) return "NINO";
        if (edad >= EdadMinimaAdultoMayor) return "ADULTO_MAYOR";
        return "ADULTO";
    }

    public static void ValidarFechaNacimiento(DateOnly? nacimiento, DateOnly hoy)
    {
        if (nacimiento is null)
            throw new SecurityFault(400, "La fecha de nacimiento del pasajero es obligatoria.");
        if (nacimiento.Value >= hoy)
            throw new SecurityFault(400, "La fecha de nacimiento debe ser anterior a hoy.");
        if (EdadEn(nacimiento.Value, hoy) > EdadMaxima)
            throw new SecurityFault(400, $"La fecha de nacimiento no es valida (edad mayor a {EdadMaxima} años).");
    }

    // Un adulto mayor puede viajar como ADULTO si no quiere usar la categoria; el resto debe coincidir.
    public static bool CategoriaCoincide(string tipo, DateOnly nacimiento, DateOnly fechaViaje)
    {
        var esperada = CategoriaPara(nacimiento, fechaViaje);
        return tipo == esperada || (esperada == "ADULTO_MAYOR" && tipo == "ADULTO");
    }
}
