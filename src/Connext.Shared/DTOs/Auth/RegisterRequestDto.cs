using System.ComponentModel.DataAnnotations;

namespace Connext.Shared.DTOs.Auth;

public class RegisterRequestDto
{
    [Required(ErrorMessage = "Tên hiển thị không được để trống.")]
    [StringLength(100, ErrorMessage = "Tên hiển thị tối đa 100 ký tự.")]
    public string FullName { get; set; } = string.Empty;   // tên hiển thị

    [Required(ErrorMessage = "Số điện thoại không được để trống.")]
    [StringLength(20, ErrorMessage = "Số điện thoại tối đa 20 ký tự.")]
    public string Phone { get; set; } = string.Empty;

    [Required(ErrorMessage = "Email không được để trống.")]
    [EmailAddress(ErrorMessage = "Email không hợp lệ.")]
    [StringLength(256, ErrorMessage = "Email tối đa 256 ký tự.")]
    public string Email { get; set; } = string.Empty;
}